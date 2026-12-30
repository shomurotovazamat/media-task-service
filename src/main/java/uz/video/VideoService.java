package uz.video;

import com.google.gson.Gson;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/** Asosiy ish shu yerda: video haqida ma'lumot olish va uni yuklash. */
public class VideoService {

    // Vaqtinchalik papkalar nomi shu so'z bilan boshlanadi: video-yuklovchi123456
    private static final String TEMP_PREFIX = "video-yuklovchi";

    // Bir videoning nechta bo'lagi bir vaqtda yuklanadi. Tezlikni shu son bilan sozlash mumkin
    private static final String PARALLEL_PARTS = "8";

    // yt-dlp har safar shunday qator yozadi: HOLAT 3.2% 1500000 640 2100000000
    private static final String PROGRESS_TEMPLATE = "download:HOLAT %(progress._percent_str)s %(progress.speed|0)s"
            + " %(progress.eta|0)s %(progress.total_bytes,progress.total_bytes_estimate|0)s";
    private static final Pattern PROGRESS = Pattern.compile(
            "^HOLAT\\s+([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)");

    private final Tools tools;
    private final Gson gson = new Gson();
    private final Map<String, DownloadJob> jobs = new ConcurrentHashMap<>();
    // Bir vaqtda ko'pi bilan 3 ta video yuklanadi, qolganlari navbatda kutadi
    private final ExecutorService executor = Executors.newFixedThreadPool(3);

    public VideoService(Tools tools) {
        this.tools = tools;
    }

    // yt-dlp qaytaradigan katta JSON dan bizga kerakli maydonlar
    private record YtDlpVideo(String title, String thumbnail, String uploader, Double duration, List<Format> formats) {
    }

    private record Format(String format_id, Integer height) {
    }

    /** Video nomi, rasmi va mavjud sifatlarini topadi. */
    public VideoInfo getInfo(String link) throws IOException, InterruptedException {
        StringBuilder json = new StringBuilder();
        runYtDlp(List.of("-J", "--", Site.findUrl(link)), json::append);
        YtDlpVideo video = gson.fromJson(json.toString(), YtDlpVideo.class);

        return new VideoInfo(video.title(), video.thumbnail(), video.uploader(), video.duration(),
                findQualities(video.formats()));
    }

    private List<Integer> findQualities(List<Format> formats) {
        List<Format> videos = formats.stream()
                .filter(format -> format.height() != null)
                .toList();
        // VK tayyor mp4 larni url720, url1080 deb nomlaydi. Ular bo'lsa, faqat shularni ko'rsatamiz
        List<Format> readyMp4 = videos.stream()
                .filter(format -> format.format_id().startsWith("url"))
                .toList();

        return (readyMp4.isEmpty() ? videos : readyMp4).stream()
                .map(Format::height)
                .distinct()
                .sorted(Comparator.reverseOrder())
                .toList();
    }

    /** Yuklashni alohida threadda boshlaydi va uning id sini darrov qaytaradi. */
    public String startDownload(String link, String quality) {
        String url = Site.findUrl(link);
        if (quality == null || !quality.matches("mp3|\\d{2,4}")) {
            throw new UserException("Такого качества нет. Выберите другое.");
        }
        String id = UUID.randomUUID().toString();
        DownloadJob job = new DownloadJob();
        jobs.put(id, job);
        executor.submit(() -> download(job, url, quality));
        return id;
    }

    public DownloadJob getJob(String id) {
        DownloadJob job = jobs.get(id);
        if (job == null) {
            throw new UserException("Это скачивание не найдено. Начните заново.");
        }
        return job;
    }

    /** Fayl brauzerga berib bo'lingach, vaqtinchalik nusxani o'chiradi. */
    public void removeJob(String id) {
        DownloadJob job = jobs.remove(id);
        if (job != null && job.isReady()) {
            deleteFolder(job.getFile().getParent());
        }
    }

    /** Main yuklash paytida to'xtatilgan bo'lsa, chala fayllar qolib ketadi. Shularni o'chiradi. */
    public void deleteOldFolders() {
        Path temp = Path.of(System.getProperty("java.io.tmpdir"));
        List<Path> folders;
        try (Stream<Path> files = Files.list(temp)) {
            folders = files
                    .filter(path -> path.getFileName().toString().matches(TEMP_PREFIX + "\\d+"))
                    .toList();
        } catch (IOException e) {
            System.err.println("Eski fayllarni tekshirib bo'lmadi: " + e);
            return;
        }
        folders.forEach(VideoService::deleteFolder);
        if (!folders.isEmpty()) {
            System.out.println("Eski chala yuklashlar tozalandi: " + folders.size() + " ta");
        }
    }

    private void download(DownloadJob job, String url, String quality) {
        Path folder = null;
        try {
            folder = Files.createTempDirectory(TEMP_PREFIX);
            runYtDlp(downloadArguments(url, quality, folder), line -> {
                Matcher matcher = PROGRESS.matcher(line);
                if (matcher.find()) {
                    job.setProgress(new Progress(
                            Double.parseDouble(matcher.group(1)),
                            Double.parseDouble(matcher.group(2)),
                            Double.parseDouble(matcher.group(3)),
                            Double.parseDouble(matcher.group(4))));
                }
            });
            job.finish(findFile(folder));
        } catch (UserException e) {
            job.fail(e.getMessage());
        } catch (Exception e) {
            e.printStackTrace();
            job.fail("Непредвиденная ошибка. Подробности в консоли IntelliJ.");
        }
        if (!job.isReady() && folder != null) {
            deleteFolder(folder);
        }
    }

    private List<String> downloadArguments(String url, String quality, Path folder) {
        List<String> arguments = new ArrayList<>();
        if (quality.equals("mp3")) {
            arguments.addAll(List.of("-f", "ba/w", "-x", "--audio-format", "mp3"));
        } else {
            arguments.addAll(List.of(
                    "-f", videoFormat(Integer.parseInt(quality)),
                    "-S", "vcodec:h264,acodec:aac", // hamma pleyerda ochiladigan kodeklar afzal
                    "--merge-output-format", "mp4"));
        }
        arguments.addAll(List.of(
                "--ffmpeg-location", tools.ffmpeg(),
                "--windows-filenames",
                "-N", PARALLEL_PARTS,
                "--newline", "--progress-template", PROGRESS_TEMPLATE,
                "-o", folder.resolve("%(title).120B.%(ext)s").toString(),
                "--", url));
        return arguments;
    }

    /**
     * yt-dlp uchun format tanlash qoidasi. "/" belgisi "yoki" degani: birinchi topilgani olinadi.
     * Bo'laklangan video (m3u8) birinchi turadi, chunki uni 8 ta ulanish bilan yuklash mumkin.
     * Tayyor mp4 esa bitta ulanishda yuklanadi, shuning uchun u zaxirada.
     */
    private static String videoFormat(int height) {
        // Keng ekranli kinoda balandlik kichikroq bo'ladi (1920x804), shuning uchun avval enini solishtiramiz
        int width = Math.round(height * 16 / 9f);
        String byWidth = "[protocol^=m3u8][width>=%d][width<=%d]".formatted(width - 4, width + 4);
        String byHeight = "[protocol^=m3u8][aspect_ratio>1][height>=%d][height<=%d]".formatted(height - 4, height + 4);

        return String.join("/",
                "bv*" + byWidth + "+ba", "b" + byWidth,
                "bv*" + byHeight + "+ba", "b" + byHeight,
                "b[format_id^=url][height=%d]".formatted(height),
                "bv*[height=%d]+ba".formatted(height),
                "b[height=%d]".formatted(height));
    }

    /** yt-dlp ni alohida jarayon qilib ishga tushiradi va u yozgan har bir qatorni onLine ga beradi. */
    private void runYtDlp(List<String> arguments, Consumer<String> onLine) throws IOException, InterruptedException {
        List<String> command = new ArrayList<>(List.of(
                tools.ytDlp(), "--no-playlist", "--encoding", "utf-8"));
        command.addAll(arguments);

        Path errorLog = Files.createTempFile("yt-dlp", ".log");
        try {
            Process process = new ProcessBuilder(command)
                    .redirectError(errorLog.toFile())
                    .start();
            try (BufferedReader reader = process.inputReader(StandardCharsets.UTF_8)) {
                reader.lines().forEach(onLine);
            }
            if (process.waitFor() != 0) {
                String errors = new String(Files.readAllBytes(errorLog), StandardCharsets.UTF_8);
                System.err.println(errors);
                throw new UserException(lastError(errors));
            }
        } finally {
            Files.deleteIfExists(errorLog);
        }
    }

    private static String lastError(String errors) {
        return errors.lines()
                .filter(line -> line.startsWith("ERROR"))
                .reduce((first, second) -> second)
                // "ERROR: [vk] 5_3: Access denied" -> "Access denied"
                .map(line -> line.replaceFirst("^ERROR:\\s*(\\[[^]]+]\\s*)?([\\w-]+:\\s+)?", ""))
                .map(reason -> "Не удалось получить видео. Причина: " + reason)
                .orElse("Не удалось получить видео. Подробности в консоли IntelliJ.");
    }

    private static Path findFile(Path folder) throws IOException {
        try (Stream<Path> files = Files.list(folder)) {
            return files.findFirst().orElseThrow(() -> new UserException("Файл не найден. Скачайте видео заново."));
        }
    }

    private static void deleteFolder(Path folder) {
        try (Stream<Path> walk = Files.walk(folder)) {
            // Avval ichidagi fayllar, keyin papkaning o'zi
            for (Path path : walk.sorted(Comparator.reverseOrder()).toList()) {
                Files.delete(path);
            }
        } catch (IOException e) {
            System.err.println("Vaqtinchalik papka o'chmadi: " + e);
        }
    }
}
