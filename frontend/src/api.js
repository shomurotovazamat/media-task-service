async function request(path, options) {
    let response;
    try {
        response = await fetch("/api/" + path, options);
    } catch {
        throw new Error("Программа не запущена. Запустите Main в IntelliJ и попробуйте снова.");
    }
    const data = await response.json().catch(() => ({error: "Сервер прислал непонятный ответ. Попробуйте снова."}));
    if (!response.ok) throw new Error(data.error);
    return data;
}

const post = (path, body) =>
    request(path, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(body),
    });

export const getInfo = (url) => post("info", {url});
export const startDownload = (url, quality) => post("download", {url, quality});
export const getProgress = (id) => request("progress/" + id);
export const fileUrl = (id) => "/api/file/" + id;
