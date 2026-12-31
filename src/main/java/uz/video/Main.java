package uz.video;

import java.awt.Desktop;
import java.net.URI;

public class Main {

    private static final int PORT = 8080;

    public static void main(String[] args) throws Exception {
        Tools tools = Tools.prepare();

        VideoService videoService = new VideoService(tools);
        WebServer webServer = new WebServer(videoService);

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
