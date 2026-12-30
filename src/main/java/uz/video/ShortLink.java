package uz.video;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Rutube'ning "Поделиться" tugmasi qisqa havola beradi: https://r2be.ru/WPsex6g
 * Server unga javoban "asl manzil mana bu yerda" deydi (HTTP 301/302, Location sarlavhasi).
 */
public class ShortLink {

    private static final Pattern SHORT = Pattern.compile("https?://r2be\\.ru/[\\w-]+\\S*");
    private static final int MAX_REDIRECTS = 5;

    // NEVER: yo'naltirishga o'zimiz ergashamiz, shunda butun sahifani yuklash shart emas
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    /** Matnda qisqa havola bo'lsa, asl manzilni qaytaradi. Bo'lmasa, matnning o'zini qaytaradi. */
    public static String expand(String text) {
        Matcher matcher = SHORT.matcher(text);
        if (!matcher.find()) {
            return text;
        }
        try {
            return follow(URI.create(matcher.group()));
        } catch (IOException | IllegalArgumentException e) {
            throw new UserException("Не удалось открыть короткую ссылку. Скопируйте адрес со страницы видео.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new UserException("Поиск прерван. Попробуйте снова.");
        }
    }

    static String follow(URI address) throws IOException, InterruptedException {
        for (int i = 0; i < MAX_REDIRECTS && !"rutube.ru".equals(address.getHost()); i++) {
            HttpRequest request = HttpRequest.newBuilder(address)
                    .header("User-Agent", "Mozilla/5.0")
                    .timeout(Duration.ofSeconds(15))
                    .build();
            HttpResponse<Void> response = CLIENT.send(request, BodyHandlers.discarding());
            Optional<String> location = response.headers().firstValue("Location");
            if (location.isEmpty()) {
                break; // boshqa yo'naltirish yo'q
            }
            address = address.resolve(location.get());
        }
        return address.toString();
    }
}
