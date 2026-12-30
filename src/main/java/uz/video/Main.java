package uz.video;

import java.awt.Desktop;
import java.net.URI;

/** Dastur shu yerdan boshlanadi. */
public class Main {

    private static final int PORT = 8080;

    public static void main(String[] args) throws Exception {
        // 1. Yordamchi dasturlar (yt-dlp, ffmpeg) borligini tekshiramiz, yo'q bo'lsa yuklab olamiz
        Tools tools = Tools.prepare();

        // 2. Obyektlarni bir-biriga ulaymiz: WebServer -> VideoService -> Tools
        VideoService videoService = new VideoService(tools);
        WebServer webServer = new WebServer(videoService);

        // 3. Serverni yoqamiz va brauzerni ochamiz
        webServer.start(PORT);
        openBrowser("http://localhost:" + PORT);
    }

    private static void openBrowser(String address) {
        System.out.println("Sayt tayyor: " + address);
        try {
            Desktop.getDesktop().browse(URI.create(address));
        } catch (Exception e) {
            System.out.println("Brauzerda shu manzilni o'zingiz oching.");
        }
    }
}
