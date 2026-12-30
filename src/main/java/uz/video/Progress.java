package uz.video;

/**
 * Yuklashning ayni paytdagi holati.
 * Tezlik bayt/soniyada, hajm baytda. Hali noma'lum bo'lsa, 0 bo'ladi.
 */
public record Progress(double percent, double speed, double secondsLeft, double totalBytes) {

    public static final Progress START = new Progress(0, 0, 0, 0);
}
