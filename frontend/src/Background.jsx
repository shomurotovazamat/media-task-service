import {useEffect, useRef} from "react";
import {startBackground} from "./background.js";

export default function Background() {
    const canvas = useRef(null);
    useEffect(() => startBackground(canvas.current), []);
    return <canvas ref={canvas} className="background" aria-hidden="true"/>;
}
