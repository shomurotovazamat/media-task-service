package uz.video;

import java.nio.file.Path;

public class DownloadJob {

    private volatile Progress progress = Progress.START;
    private volatile Path file;
    private volatile String error;

    public void setProgress(Progress progress) {
        this.progress = progress;
    }

    public void finish(Path file) {
        this.file = file;
    }

    public void fail(String error) {
        this.error = error;
    }

    public Progress getProgress() {
        return progress;
    }

    public Path getFile() {
        return file;
    }

    public String getError() {
        return error;
    }

    public boolean isReady() {
        return file != null;
    }
}
