package uz.video;

/** Matnini foydalanuvchiga ko'rsatsa bo'ladigan xato. */
public class UserException extends RuntimeException {
    public UserException(String message) {
        super(message);
    }
}
