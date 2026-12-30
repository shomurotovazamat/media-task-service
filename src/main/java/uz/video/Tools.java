package uz.video;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Ikkita tashqi dastur: yt-dlp videoni yuklaydi, ffmpeg MP3 yasaydi va video bo'laklarini birlashtiradi.
 * Windows'da ular birinchi ishga tushishda bin/ papkasiga o'zi yuklanadi.
 */
public record Tools(String ytDlp, String ffmpeg) {

    private static final Path BIN = Path.of("bin").toAbsolutePath();
    private static final Path FFMPEG_FOLDER = BIN.resolve("ffmpeg");

    private static final String YT_DLP_URL =
            "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe";
    private static final String FFMPEG_URL =
            "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl-shared.zip";

    public static Tools prepare() throws IOException, InterruptedException {
        if (!System.getProperty("os.name").startsWith("Windows")) {
            // Linux va macOS: ikkalasini o'zingiz o'rnatasiz
            return new Tools(findInstalled("yt-dlp"), findInstalled("ffmpeg"));
        }

        Path ytDlp = BIN.resolve("yt-dlp.exe");
        if (Files.notExists(ytDlp)) {
            System.out.println("yt-dlp yuklanmoqda (faqat birinchi marta)...");
            downloadYtDlp(ytDlp);
        }
        if (Files.notExists(FFMPEG_FOLDER)) {
            System.out.println("ffmpeg yuklanmoqda (faqat birinchi marta, bir necha daqiqa kuting)...");
            downloadFfmpeg();
        }
        return new Tools(ytDlp.toString(), FFMPEG_FOLDER.toString());
    }

    /** Dasturni PATH dagi papkalardan qidiradi. */
    private static String findInstalled(String name) throws IOException {
        for (String folder : System.getenv("PATH").split(File.pathSeparator)) {
            Path file = Path.of(folder, name);
            if (Files.isExecutable(file)) {
                return file.toString();
            }
        }
        throw new IOException(name + " o'rnatilmagan");
    }

    private static void downloadYtDlp(Path target) throws IOException, InterruptedException {
        Files.createDirectories(BIN);
        // Avval .part nomi bilan yozamiz: internet uzilsa, chala fayl tayyor deb hisoblanmaydi
        Path partial = BIN.resolve("yt-dlp.part");
        try (InputStream input = open(YT_DLP_URL)) {
            Files.copy(input, partial, StandardCopyOption.REPLACE_EXISTING);
        }
        Files.move(partial, target);
    }

    /** Zip ichidagi bin/ papkasidan .exe va .dll fayllarni chiqarib oladi. */
    private static void downloadFfmpeg() throws IOException, InterruptedException {
        Path partial = BIN.resolve("ffmpeg.part");
        Files.createDirectories(partial);
        try (ZipInputStream zip = new ZipInputStream(open(FFMPEG_URL))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                String name = entry.getName().substring(entry.getName().lastIndexOf('/') + 1);
                boolean needed = entry.getName().contains("/bin/")
                        && (name.endsWith(".exe") || name.endsWith(".dll"));
                if (needed) {
                    Files.copy(zip, partial.resolve(name), StandardCopyOption.REPLACE_EXISTING);
                }
            }
        }
        Files.move(partial, FFMPEG_FOLDER);
    }

    private static InputStream open(String url) throws IOException, InterruptedException {
        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL) // GitHub faylni boshqa manzilga yo'naltiradi
                .build();
        HttpResponse<InputStream> response = client.send(
                HttpRequest.newBuilder(URI.create(url)).build(), BodyHandlers.ofInputStream());
        if (response.statusCode() != 200) {
            throw new IOException("Yuklab bo'lmadi, kod " + response.statusCode() + ": " + url);
        }
        return response.body();
    }
}
