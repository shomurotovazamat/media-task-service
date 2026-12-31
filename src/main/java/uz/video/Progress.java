package uz.video;

public record Progress(double percent, double speed, double secondsLeft, double totalBytes) {

    public static final Progress START = new Progress(0, 0, 0, 0);
}
