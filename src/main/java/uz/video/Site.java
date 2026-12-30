package uz.video;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Qo'llab-quvvatlanadigan saytlar. Har birining havolasini tanish uchun o'z regex'i bor.
 * Yangi sayt qo'shish uchun shu yerga yana bitta qiymat yoziladi.
 */
public enum Site {

    // vk.com/video-1_2, vkvideo.ru/video-1_2, vk.com/clip-1_2 ...
    VK("https?://(?:[a-z]+\\.)?(?:vkvideo\\.ru|vk\\.com|vk\\.ru)/\\S*?((?:video|clip)-?\\d+_\\d+)") {
        @Override
        String buildUrl(Matcher matcher) {
            return "https://vkvideo.ru/" + matcher.group(1);
        }
    },

    // rutube.ru/video/<32 ta belgi>/, /shorts/, /play/embed/ ... Yopiq havolalarda ?p=kalit ham bo'ladi
    RUTUBE("https?://(?:www\\.)?rutube\\.ru/(?:[a-z]+/)+([\\da-z]{32})(?:\\S*?[?&]p=([\\w-]+))?") {
        @Override
        String buildUrl(Matcher matcher) {
            String url = "https://rutube.ru/video/" + matcher.group(1) + "/";
            String key = matcher.group(2);
            return key == null ? url : url + "?p=" + key;
        }
    };

    private final Pattern pattern;

    Site(String regex) {
        this.pattern = Pattern.compile(regex);
    }

    /** Topilgan bo'laklardan toza havola yasaydi. Har bir sayt buni o'zicha bajaradi. */
    abstract String buildUrl(Matcher matcher);

    /** Matn ichidan video havolasini topadi. Hech bir saytga mos kelmasa, xato beradi. */
    public static String findUrl(String text) {
        if (text != null) {
            text = ShortLink.expand(text);
            for (Site site : values()) {
                Matcher matcher = site.pattern.matcher(text);
                if (matcher.find()) {
                    return site.buildUrl(matcher);
                }
            }
        }
        throw new UserException("Это не похоже на ссылку на видео VK или Rutube. Скопируйте адрес со страницы видео.");
    }
}
