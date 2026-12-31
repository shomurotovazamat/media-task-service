import {useEffect, useRef} from "react";
import {startParticles} from "./particles.js";

export default function Particles() {
    const canvas = useRef(null);
    useEffect(() => startParticles(canvas.current), []);
    return <canvas ref={canvas} className="particles" aria-hidden="true"/>;
}
