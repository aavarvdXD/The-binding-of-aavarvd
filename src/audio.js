// Procedural sound effects (WebAudio). The AudioContext is created lazily on the first sound.
let AC;
const sword = new Audio("./assets/floor2/sword.wav");
sword.volume = 0.35;

export function bladeSound() {
    sword.currentTime = 0;
    sword.play().catch(() => {});
}

const bgMusic = new Audio("./assets/audio/background.wav")
bgMusic.loop = true
bgMusic.volume = 0.35
bgMusic.preload = "auto"

const menuMusic = new Audio("./assets/audio/menu.wav")
menuMusic.loop = true
menuMusic.volume = 0.4
menuMusic.preload = "auto"

const shopMusic = new Audio("./assets/audio/shop.wav")
shopMusic.loop = true
shopMusic.volume = 0.35
shopMusic.preload = "auto"

export function playMusic() {
    if (!bgMusic.paused) return

    bgMusic.play().catch((e) => {
        console.warn("bgMusic failed to play: ", e)
    })
}

export function stopMusic() {
    bgMusic.pause()
}

export function playMenuMusic() {
    if (!menuMusic.paused) return

    menuMusic.play().catch((e) => {
        console.warn("menuMusic failed to play: ", e)
    })
}

export function stopMenuMusic() {
    menuMusic.pause()
    menuMusic.currentTime = 0
}

export function playShopMusic() {
    // Pause background music when entering shop
    if (!bgMusic.paused) {
        bgMusic.pause()
    }
    if (!shopMusic.paused) return

    shopMusic.play().catch((e) => {
        console.warn("shopMusic failed to play: ", e)
    })
}

export function stopShopMusic() {
    shopMusic.pause()
    shopMusic.currentTime = 0
    // Resume background music when leaving shop
    if (bgMusic.paused) {
        bgMusic.play().catch((e) => {
            console.warn("bgMusic failed to resume: ", e)
        })
    }
}

// Modal pause preserves playback position. A restored run resumes room music.
export function pauseAudio() {
    for (const track of [bgMusic, shopMusic, menuMusic, sword]) track.pause();
    if (AC?.state === "running") AC.suspend().catch(() => {});
}
export function resumeAudio(shop) {
    if (AC?.state === "suspended") AC.resume().catch(() => {});
    stopMenuMusic();
    if (shop) playShopMusic();
    else stopShopMusic();
}

export function setMusicVolume(volume) {
    bgMusic.volume = Math.max(0, Math.min(1, volume))
}

export function sfx(f, d, t = "square", v = 0.05, s = 0) {
    try {
        AC = AC || new AudioContext();
        const o = AC.createOscillator(),
            a = AC.createGain();
        o.type = t;
        o.frequency.setValueAtTime(f, AC.currentTime);
        o.frequency.exponentialRampToValueAtTime(
            Math.max(30, f + s),
            AC.currentTime + d,
        );
        a.gain.setValueAtTime(v, AC.currentTime);
        a.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + d);
        o.connect(a).connect(AC.destination);
        o.start();
        o.stop(AC.currentTime + d);
    } catch (e) {}
}
