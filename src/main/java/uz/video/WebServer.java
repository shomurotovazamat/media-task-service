package uz.video;

import com.google.gson.Gson;
import com.google.gson.JsonParseException;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Brauzer bilan gaplashadi.
 *
 * GET  /                  sayt (React fayllari)
 * POST /api/info          {url}           -> video nomi va sifatlari
 * POST /api/download      {url, quality}  -> {id}
 * GET  /api/progress/{id}                 -> {progress, ready}
 * GET  /api/file/{id}                     -> tayyor fayl
 */
public class WebServer {

    private static final Map<String, String> CONTENT_TYPES = Map.of(
            "html", "text/html; charset=utf-8",
            "js", "text/javascript; charset=utf-8",
            "css", "text/css; charset=utf-8",
            "woff2", "font/woff2");

    // Bizning saytning o'z manzillari. Boshqa sayt yuborgan so'rovda bu yerda begona nom turadi
    private static final Pattern LOCAL_ADDRESS = Pattern.compile("(http://)?(localhost|127\\.0\\.0\\.1)(:\\d+)?");

    private final VideoService videoService;
    private final Gson gson = new Gson();

    public WebServer(VideoService videoService) {
        this.videoService = videoService;
    }

    // So'rov va javoblarning ko'rinishi
    private record InfoRequest(String url) {
    }

    private record DownloadRequest(String url, String quality) {
    }

    private record DownloadResponse(String id) {
    }

    private record ProgressResponse(Progress progress, boolean ready) {
    }

    private record ErrorResponse(String error) {
    }

    public void start(int port) throws IOException {
        // Loopback = 127.0.0.1: saytni faqat shu kompyuterdan ochish mumkin
        InetSocketAddress address = new InetSocketAddress(InetAddress.getLoopbackAddress(), port);
        HttpServer server = HttpServer.create(address, 0);
        // Port band bo'lmadi, demak boshqa nusxa ishlamayapti va eski fayllarni bemalol o'chirsa bo'ladi
        videoService.deleteOldFolders();

        server.createContext("/", onlyLocal(this::sendPage));
        server.createContext("/api/info", onlyLocal(json(this::info)));
        server.createContext("/api/download", onlyLocal(json(this::download)));
        server.createContext("/api/progress/", onlyLocal(json(this::progress)));
        server.createContext("/api/file/", onlyLocal(this::sendFile));

        // Har bir so'rov alohida virtual threadda ishlaydi, biri ikkinchisini kuttirmaydi
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.start();
    }

    // ---------- API ----------

    private Object info(HttpExchange exchange) throws Exception {
        InfoRequest request = readJson(exchange, InfoRequest.class);
        return videoService.getInfo(request.url());
    }

    private Object download(HttpExchange exchange) throws Exception {
        DownloadRequest request = readJson(exchange, DownloadRequest.class);
        return new DownloadResponse(videoService.startDownload(request.url(), request.quality()));
    }

    private Object progress(HttpExchange exchange) {
        DownloadJob job = videoService.getJob(lastPathPart(exchange));
        if (job.getError() != null) {
            throw new UserException(job.getError());
        }
        return new ProgressResponse(job.getProgress(), job.isReady());
    }

    private void sendFile(HttpExchange exchange) throws IOException {
        String id = lastPathPart(exchange);
        DownloadJob job;
        try {
            job = videoService.getJob(id);
        } catch (UserException e) {
            send(exchange, 404, "text/plain; charset=utf-8", e.getMessage().getBytes(StandardCharsets.UTF_8));
            return;
        }
        if (!job.isReady()) {
            send(exchange, 404, "text/plain; charset=utf-8", "Файл ещё не готов".getBytes(StandardCharsets.UTF_8));
            return;
        }

        Path file = job.getFile();
        String name = URLEncoder.encode(file.getFileName().toString(), StandardCharsets.UTF_8).replace("+", "%20");
        exchange.getResponseHeaders().set("Content-Type", "application/octet-stream");
        // attachment: brauzer faylni ochmaydi, yuklab oladi
        exchange.getResponseHeaders().set("Content-Disposition", "attachment; filename*=UTF-8''" + name);
        exchange.sendResponseHeaders(200, Files.size(file));
        try (OutputStream output = exchange.getResponseBody()) {
            Files.copy(file, output);
        }
        videoService.removeJob(id);
    }

    // ---------- React fayllari: src/main/resources/static ----------

    private void sendPage(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.equals("/")) {
            path = "/index.html";
        }
        String type = CONTENT_TYPES.get(path.substring(path.lastIndexOf('.') + 1));
        // Faqat html, js, css va shriftlar beriladi va ".." bilan boshqa papkaga chiqib bo'lmaydi
        if (type == null || path.contains("..")) {
            send(exchange, 404, "text/plain", "404".getBytes(StandardCharsets.UTF_8));
            return;
        }
        try (InputStream input = WebServer.class.getResourceAsStream("/static" + path)) {
            if (input == null) {
                send(exchange, 404, "text/plain", "404".getBytes(StandardCharsets.UTF_8));
            } else {
                send(exchange, 200, type, input.readAllBytes());
            }
        }
    }

    // ---------- Yordamchi metodlar ----------

    /**
     * Begona sayt brauzer orqali localhost'ga yashirincha so'rov yuborsa, uni rad etadi.
     * Host - so'rov qaysi manzilga kelgani, Origin - uni qaysi sayt yuborgani. Brauzer ularni o'zi yozadi.
     */
    private static HttpHandler onlyLocal(HttpHandler handler) {
        return exchange -> {
            String host = exchange.getRequestHeaders().getFirst("Host");
            String origin = exchange.getRequestHeaders().getFirst("Origin");
            boolean hostIsOurs = host != null && LOCAL_ADDRESS.matcher(host).matches();
            // Oddiy GET so'rovlarda Origin bo'lmasligi mumkin, bu normal holat
            boolean originIsOurs = origin == null || LOCAL_ADDRESS.matcher(origin).matches();

            if (hostIsOurs && originIsOurs) {
                handler.handle(exchange);
            } else {
                send(exchange, 403, "text/plain; charset=utf-8", "Запрещено".getBytes(StandardCharsets.UTF_8));
            }
        };
    }

    private interface Action {
        Object run(HttpExchange exchange) throws Exception;
    }

    /** Action natijasini JSON qilib yuboradi, xatolarni ham bir joyda ushlaydi. */
    private HttpHandler json(Action action) {
        return exchange -> {
            int status = 200;
            Object response;
            try {
                response = action.run(exchange);
            } catch (UserException e) {
                status = 400;
                response = new ErrorResponse(e.getMessage());
            } catch (Exception e) {
                e.printStackTrace();
                status = 500;
                response = new ErrorResponse("Ошибка на сервере. Подробности в консоли IntelliJ.");
            }
            byte[] body = gson.toJson(response).getBytes(StandardCharsets.UTF_8);
            send(exchange, status, "application/json; charset=utf-8", body);
        };
    }

    private <T> T readJson(HttpExchange exchange, Class<T> type) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        try {
            T request = gson.fromJson(body, type);
            if (request != null) {
                return request;
            }
        } catch (JsonParseException e) {
            // pastdagi xato beriladi
        }
        throw new UserException("Неверный запрос");
    }

    private static String lastPathPart(HttpExchange exchange) {
        String path = exchange.getRequestURI().getPath();
        return path.substring(path.lastIndexOf('/') + 1);
    }

    private static void send(HttpExchange exchange, int status, String type, byte[] body) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.sendResponseHeaders(status, body.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(body);
        }
    }
}
