import {useState} from "react";
import {fileUrl, getProgress, startDownload} from "./api.js";
import {formatDuration, formatPercent, formatSize} from "./format.js";

const PAGE_TITLE = document.title;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function describe({percent, speed, secondsLeft, totalBytes}) {
    if (percent >= 100) return "Собираем файл…";
    const parts = [];
    if (totalBytes) parts.push(`Всего ${formatSize(totalBytes)}`);
    if (speed) parts.push(`${formatSize(speed)}/с`);
    if (secondsLeft) parts.push(`осталось ${formatDuration(secondsLeft)}`);
    return parts.join(", ") || "Начинаем…";
}

function Option({value, label, selected, onSelect}) {
    return (
        <label>
            <input type="radio" name="quality" value={value} checked={selected === value}
                   onChange={() => onSelect(value)}/>
            <span>{label}</span>
        </label>
    );
}

export default function VideoCard({video, onBusy}) {
    const [quality, setQuality] = useState(String(video.qualities[0] ?? "mp3"));
    const [busy, setBusy] = useState(false);
    const [percent, setPercent] = useState(null);
    const [status, setStatus] = useState("");
    const [failed, setFailed] = useState(false);

    function showPercent(value) {
        setPercent(value);
        document.title = value === null ? PAGE_TITLE : `${formatPercent(value)} ${video.title ?? ""}`;
    }

    async function download() {
        setBusy(true);
        onBusy(true);
        setFailed(false);
        setPercent(0);
        setStatus("Начинаем…");
        try {
            const {id} = await startDownload(video.url, quality);
            let job;
            do {
                await wait(500);
                job = await getProgress(id);
                showPercent(job.progress.percent);
                setStatus(describe(job.progress));
            } while (!job.ready);
            showPercent(100);
            window.location.href = fileUrl(id);
            setStatus("Готово. Файл сохраняется в папку загрузок браузера.");
        } catch (e) {
            showPercent(null);
            setFailed(true);
            setStatus(e.message);
        }
        document.title = PAGE_TITLE;
        setBusy(false);
        onBusy(false);
    }

    const details = [video.uploader, video.duration && formatDuration(video.duration)].filter(Boolean);

    return (
        <section className="card">
            <header>
                {video.thumbnail && <img src={video.thumbnail} alt=""/>}
                <div>
                    <h2>{video.title || "Видео без названия"}</h2>
                    <p className="soft">{details.join(", ")}</p>
                </div>
            </header>

            <div className="formats">
                {video.qualities.length > 0 && (
                    <fieldset disabled={busy}>
                        <legend>Видео, MP4</legend>
                        <div className="options">
                            {video.qualities.map((height) => (
                                <Option key={height} value={String(height)} label={`${height}p`} selected={quality}
                                        onSelect={setQuality}/>
                            ))}
                        </div>
                    </fieldset>
                )}
                <fieldset disabled={busy}>
                    <legend>Только звук</legend>
                    <div className="options">
                        <Option value="mp3" label="MP3" selected={quality} onSelect={setQuality}/>
                    </div>
                </fieldset>
            </div>

            {!busy && <button className="save" onClick={download}>Скачать</button>}
            {busy && percent !== null && (
                <div className="progress">
                    <strong>{formatPercent(percent)}</strong>
                    <progress max="100" value={percent} aria-label="Скачано"/>
                </div>
            )}
            {status && <p className={failed ? "status bad" : "status"} role="status">{status}</p>}
        </section>
    );
}
