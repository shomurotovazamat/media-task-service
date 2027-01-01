import { useState } from "react";
import { getInfo } from "./api.js";
import Background from "./Background.jsx";
import VideoCard from "./VideoCard.jsx";

export default function App() {
  const [url, setUrl] = useState("");
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  async function search(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setVideo(null);
    try {
      const info = await getInfo(url);
      setVideo({ ...info, url });
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }

  let message = "";
  if (loading) message = "Ищем видео…";
  else if (error) message = error;
  else if (!video) message = "Подойдёт ссылка со страницы видео или клипа.";

  return (
    <>
      <Background />
      <main>
        <div className={video ? "panel found" : "panel"}>
          <h1>Скачать видео из VK и Rutube</h1>
          <form className="search" onSubmit={search}>
            <input
              type="text"
              inputMode="url"
              autoComplete="off"
              required
              autoFocus
              aria-label="Ссылка на видео"
              placeholder="Вставьте ссылку на видео"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
            <button disabled={loading || downloading}>Найти</button>
          </form>
          <p className={error ? "message bad" : "message"} role="status">{message}</p>
          {video && <VideoCard video={video} onBusy={setDownloading} />}
        </div>
      </main>
    </>
  );
}
