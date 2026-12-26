/* ════════════════════════════════════════════════
   Meshing gear animation: blueprint edition
   Teeth genuinely mesh: shared module, tangent pitch
   circles, speeds ∝ 1/N, phases solved for contact.
   ════════════════════════════════════════════════ */

(function () {
    const svg = document.getElementById('gearSvg');
    if (!svg) return;

    const NS = 'http://www.w3.org/2000/svg';
    const m = 9;
    const BLUE = '#4D85FF';

    function gearPath(N, cx, cy) {
        const rp = (m * N) / 2;
        const ra = rp + m * 0.85;
        const rr = rp - m * 0.95;
        const step = (2 * Math.PI) / N;
        const f = [0, 0.18, 0.32, 0.50, 0.64, 1.0];
        let d = '';
        for (let i = 0; i < N; i++) {
            const a = i * step;
            const pts = [
                [rr, a + f[0] * step],
                [rr, a + f[1] * step],
                [ra, a + f[2] * step],
                [ra, a + f[3] * step],
                [rr, a + f[4] * step],
                [rr, a + f[5] * step],
            ];
            pts.forEach(([r, ang], j) => {
                const x = (cx + r * Math.cos(ang)).toFixed(2);
                const y = (cy + r * Math.sin(ang)).toFixed(2);
                d += (i === 0 && j === 0 ? 'M' : 'L') + x + ',' + y;
            });
        }
        return d + 'Z';
    }

    function makeGear(id, N, cx, cy) {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('id', id);
        g.setAttribute('class', 'gear');

        const body = document.createElementNS(NS, 'path');
        body.setAttribute('d', gearPath(N, cx, cy));
        body.setAttribute('stroke', BLUE);
        body.setAttribute('stroke-width', '1.4');
        body.setAttribute('fill', 'none');
        g.appendChild(body);

        const rp = (m * N) / 2;

        const pitch = document.createElementNS(NS, 'circle');
        pitch.setAttribute('cx', cx); pitch.setAttribute('cy', cy);
        pitch.setAttribute('r', rp);
        pitch.setAttribute('stroke', BLUE);
        pitch.setAttribute('stroke-width', '0.5');
        pitch.setAttribute('stroke-dasharray', '3 5');
        pitch.setAttribute('opacity', '0.4');
        g.appendChild(pitch);

        const hub = document.createElementNS(NS, 'circle');
        hub.setAttribute('cx', cx); hub.setAttribute('cy', cy);
        hub.setAttribute('r', Math.max(rp * 0.22, 8));
        hub.setAttribute('stroke', BLUE);
        hub.setAttribute('stroke-width', '1.4');
        hub.setAttribute('fill', 'none');
        g.appendChild(hub);
        svg.appendChild(g);
    }

    const A = { N: 20, cx: 235, cy: 185 };
    const B = { N: 12, cx: 357.1, cy: 108.7 };
    const C = { N: 9,  cx: 119.8, cy: 123.7 };

    makeGear('gearA', A.N, A.cx, A.cy);
    makeGear('gearB', B.N, B.cx, B.cy);
    makeGear('gearC', C.N, C.cx, C.cy);


    /* Kinematics: speeds ∝ 1/N, opposite directions: driven by a rAF loop
       so scroll / wheel / touch input can add rotation while staying meshed.
       All input drives gear A; B and C follow at exact gear ratios. */
    const gA = () => document.getElementById('gearA');
    const gB = () => document.getElementById('gearB');
    const gC = () => document.getElementById('gearC');

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const BASE_DEG_PER_S = 360 / 36;     // gear A: one rev per 36 s
    const SCROLL_GAIN = 0.22;            // deg of A per px of scroll/wheel
    let scrollAngle = 0;                 // accumulated input rotation (deg on A)
    let scrollVel = 0;                   // smoothed input velocity
    let lastScrollY = window.scrollY;

    window.addEventListener('scroll', () => {
        const dy = window.scrollY - lastScrollY;
        lastScrollY = window.scrollY;
        scrollVel += dy * SCROLL_GAIN;
    }, { passive: true });

    /* Wheel and swipe also spin the gears whenever the page itself can't move
       that way (the home hero fits one screen). When it can, the scroll
       listener above already does the work. */
    const stuck = (dy) => {
        const doc = document.documentElement;
        const room = doc.scrollHeight - doc.clientHeight;
        return room <= 2 || (dy > 0 ? window.scrollY >= room - 1 : window.scrollY <= 0);
    };

    window.addEventListener('wheel', (e) => {
        if (stuck(e.deltaY)) scrollVel += e.deltaY * SCROLL_GAIN;
    }, { passive: true });

    let touchY = null;
    const track = (e) => { touchY = e.touches.length === 1 ? e.touches[0].clientY : null; };
    window.addEventListener('touchstart', track, { passive: true });
    window.addEventListener('touchend', track, { passive: true });
    window.addEventListener('touchcancel', () => { touchY = null; }, { passive: true });
    window.addEventListener('touchmove', (e) => {
        if (touchY === null || e.touches.length !== 1) return;
        const dy = touchY - e.touches[0].clientY;   // swipe up = scroll down
        touchY = e.touches[0].clientY;
        if (stuck(dy)) scrollVel += dy * SCROLL_GAIN;
    }, { passive: true });

    let t0 = performance.now();
    function frame(t) {
        const dt = Math.min((t - t0) / 1000, 0.1);
        t0 = t;
        // ease the input velocity into angle, with decay
        scrollAngle += scrollVel * dt * 8;
        scrollVel *= Math.pow(0.0025, dt);  // smooth exponential decay

        const base = reduced ? 0 : BASE_DEG_PER_S * (t / 1000);
        const aDeg = base + scrollAngle;

        const a = gA(), b = gB(), c2 = gC();
        if (a) a.style.transform = `rotate(${aDeg}deg)`;
        if (b) b.style.transform = `rotate(${-aDeg * (A.N / B.N)}deg)`;
        if (c2) c2.style.transform = `rotate(${-aDeg * (A.N / C.N)}deg)`;
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    /* Phase alignment.
       Mesh condition for external gears: along a line of centres, the
       tooth-fraction u of one gear plus u of the other ≡ 0.5 (mod 1),
       and this sum is invariant in time when speeds ∝ 1/N. */
    const tcf = 0.41;
    const deg = (y, x) => Math.atan2(y, x) * 180 / Math.PI;
    const mod = (a, n) => ((a % n) + n) % n;

    const pA = 360 / A.N, pB = 360 / B.N, pC = 360 / C.N;

    const thAB = deg(B.cy - A.cy, B.cx - A.cx);
    const thBA = deg(A.cy - B.cy, A.cx - B.cx);
    const thAC = deg(C.cy - A.cy, C.cx - A.cx);
    const thCA = deg(A.cy - C.cy, A.cx - C.cx);

    const psiA = thAB;
    const phiA = mod(psiA - tcf * pA, pA);

    const psiB = thBA - 0.5 * pB;
    const phiB = mod(psiB - tcf * pB, pB);

    const uA_C = mod((thAC - psiA) / pA, 1);
    const uC   = mod(0.5 - uA_C, 1);
    const psiC = thCA - uC * pC;
    const phiC = mod(psiC - tcf * pC, pC);

    document.getElementById('gearA').style.rotate = phiA + 'deg';
    document.getElementById('gearB').style.rotate = phiB + 'deg';
    document.getElementById('gearC').style.rotate = phiC + 'deg';
})();
