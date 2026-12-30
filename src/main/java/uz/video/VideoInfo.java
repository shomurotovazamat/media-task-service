package uz.video;

import java.util.List;

/** Video haqida ma'lumot. Gson buni JSON ga aylantirib, brauzerga yuboradi. */
public record VideoInfo(
        String title,
        String thumbnail,
        String uploader,
        Double duration,
        List<Integer> qualities) {
}
