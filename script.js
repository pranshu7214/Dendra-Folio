// ======== CINEMATIC SCROLL PHYSICS SYSTEM v2.2 (MASTER) ========
// Premium parallax + planet motion, tuned for maximum smoothness & performance

let currentScrollY = window.scrollY;
let targetScrollY = window.scrollY;
let lastScrollY = currentScrollY;
let animationFrameId = null;

let lastSidebarUpdate = 0;

const CARD_SELECTOR = ".card:not(.card-simple):not(.card-static), .content-card:not(.card-simple):not(.card-static), .solid-glass:not(.card-simple):not(.card-static), .glass-panel";

// Performance Cache to prevent memory leaks
const physicsCache = {
    elements: null,
    metrics: null,
    sidebarElements: null,
    progressBar: null
};

// Smooth linear interpolation (Lerp)
function lerp(start, end, progress) {
    return start + (end - start) * Math.min(Math.max(progress, 0), 1);
}

// Helper for quadratic bezier curves (for smooth, cinematic paths)
function quadraticBezier(p0, p1, p2, t) {
    const oneMinusT = 1 - t;
    return oneMinusT * oneMinusT * p0 + 2 * oneMinusT * t * p1 + t * t * p2;
}

let lastRibbonProgress = -1;
function updateRibbonScrollState() {
    const ribbon = document.querySelector(".ribbon");
    if (!ribbon) return;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    
    // Smooth, slow compression: reaches resting size right when quote section almost touches the ribbon
    const quoteSection = document.getElementById("quote-section");
    const ribbonH = ribbon.offsetHeight || 60;
    
    let targetDistance;
    if (quoteSection) {
        const quoteTop = quoteSection.getBoundingClientRect().top + scrollY;
        targetDistance = Math.max(quoteTop - ribbonH - 25, 340);
    } else {
        targetDistance = Math.max(window.innerHeight * 0.60, 360);
    }

    const progress = Math.min(Math.max(scrollY / targetDistance, 0), 1);
    if (Math.abs(progress - lastRibbonProgress) > 0.003) {
        lastRibbonProgress = progress;
        ribbon.style.setProperty("--scroll-progress", progress.toFixed(3));
        if (progress >= 1) {
            ribbon.classList.add("scrolled");
        } else {
            ribbon.classList.remove("scrolled");
        }
    }
}

// Track scroll position (Passive flag makes native scrolling much faster)
window.addEventListener("scroll", () => {
    targetScrollY = window.scrollY;
    updateRibbonScrollState();

    if (animationFrameId === null) {
        animationFrameId = requestAnimationFrame(updateCinematicPhysics);
    }
}, { passive: true });

// Debounce resize to avoid browser calculation storms
let resizeTimeout = null;
let lastWindowWidth = window.innerWidth;

window.addEventListener("resize", () => {
    if (window.innerWidth === lastWindowWidth) return; // Ignore vertical-only resize (mobile URL bar)
    lastWindowWidth = window.innerWidth;

    physicsCache.metrics = null; // Drop cached metrics immediately
    if (resizeTimeout) clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
        resizeTimeout = null;
        if (animationFrameId === null) {
            animationFrameId = requestAnimationFrame(updateCinematicPhysics);
        }
    }, 150);
});

// Recalculate metrics & launch Universal Celestial Clock
function startPhysicsEngine() {
    physicsCache.metrics = null;
    updateRibbonScrollState();
    if (animationFrameId === null) {
        animationFrameId = requestAnimationFrame(updateCinematicPhysics);
    }
}

if (document.readyState === "complete" || document.readyState === "interactive") {
    startPhysicsEngine();
} else {
    window.addEventListener("DOMContentLoaded", startPhysicsEngine);
    window.addEventListener("load", startPhysicsEngine);
}

// TAB-SWITCH INSTANT RE-SYNC:
// Browsers pause requestAnimationFrame while tabs are inactive in the background.
// When returning to this tab, update Jupiter's position synchronously BEFORE the
// compositor paints the next frame, completely eliminating any split-second snap/pop!
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        physicsCache.metrics = null;
        updateCinematicPhysics(performance.now());
        if (animationFrameId === null) {
            animationFrameId = requestAnimationFrame(updateCinematicPhysics);
        }
    }
});
window.addEventListener("focus", () => {
    physicsCache.metrics = null;
    updateCinematicPhysics(performance.now());
});
window.addEventListener("pageshow", () => {
    physicsCache.metrics = null;
    updateCinematicPhysics(performance.now());
});

function updateCinematicPhysics(now) {
    now = now || performance.now();

    // 1. Initialize Elements Cache (Runs only once)
    if (!physicsCache.elements) {
        const jupiterEl = document.querySelector(".jupiter");
        const quoteSection = document.getElementById("quote-section") || document.querySelector(".page-intro");
        const librarySection = document.getElementById("library-section") || document.querySelector(".content-grid");
        const showcaseSection = document.getElementById("showcase-gallery");
        const spaceBg = document.querySelector(".space-bg");
        const cards = document.querySelectorAll(CARD_SELECTOR);
        const progressBar = document.getElementById('reading-progress');
        const isHomePage = document.body.classList.contains("home-page") || document.getElementById("showcase-gallery") !== null;


        physicsCache.elements = { jupiterEl, quoteSection, librarySection, showcaseSection, spaceBg, cards, progressBar, isHomePage };
    }
    const { jupiterEl, quoteSection, librarySection, showcaseSection, spaceBg, cards, progressBar, isHomePage } = physicsCache.elements;

    // 2. Initialize Metrics Cache (Runs on load & resize)
    if (!physicsCache.metrics) {
        const windowHeight = window.innerHeight;
        const windowWidth = window.innerWidth;
        // Normalize screen height on tall viewports
        const effectiveHeight = Math.min(windowHeight, Math.max(windowWidth * 0.72, 720));
        const maxScroll = Math.max(document.documentElement.scrollHeight - windowHeight, 1);
        
        // JUPITER: THE FULL HOMEPAGE ORBITAL GLIDE
        // Covers the WHOLE length of scrolling and parks with exactly 30% visible on right edge at maxScroll
        const sizeFactor = Math.min(Math.max(windowWidth / 1400, 0.72), 1.15);
        const endScale = 0.75 * sizeFactor;
        const endDiameter = 450 * endScale;

        // Exactly 30% visible on right edge:
        // Visible width in screen = 0.30 * endDiameter (from windowWidth - 0.30*endDiameter to windowWidth).
        // Since transform-origin is center (225px), top-left translate3d X is:
        // windowWidth - 225 + (0.20 * endDiameter).
        const endX = windowWidth - 225 + (0.20 * endDiameter);
        const endY = effectiveHeight * 0.32;

        const jupiterPath = {
            p0: { x: -180 * sizeFactor, y: effectiveHeight * 0.12 }, // Upper-left entrance at hero masthead
            p1: { x: windowWidth * 0.48, y: effectiveHeight * 0.70 }, // Deep gravitational curve across central cosmos
            p2: { x: endX, y: endY } // Settles at the right edge with exactly 30% visible at the end of scroll
        };

        physicsCache.metrics = { windowHeight, windowWidth, effectiveHeight, maxScroll, sizeFactor, jupiterPath };
    }
    const { windowHeight, windowWidth, effectiveHeight, maxScroll, sizeFactor, jupiterPath } = physicsCache.metrics;
    
    // Direct, instant 1:1 scroll tracking (Eliminates all scroll lag across the website)
    currentScrollY = targetScrollY;

    // ========== READING PROGRESS (Efficient Loop Update) ==========
    if (progressBar && maxScroll > 0) {
        const scrollPercent = (currentScrollY / maxScroll) * 100;
        progressBar.style.width = `${scrollPercent}%`;
    }

    // MOBILE OPTIMIZATION: Stop ALL heavy physics calculations on mobile to prevent lag
    if (windowWidth < 900) {
        animationFrameId = null;
        return;
    }

    // Optimization: Only update scroll-dependent elements if scroll changed
    const isScrolling = Math.abs(currentScrollY - lastScrollY) > 0.1;

    // ========== BACKGROUND PARALLAX ==========
    if (spaceBg && isScrolling) {
        if (spaceBg.classList.contains('long-read-bg')) {
            const parallaxY = currentScrollY * 0.01;
            spaceBg.style.transform = `translate3d(0, -${parallaxY.toFixed(2)}px, 0)`;
        } else {
            const maxParallax = windowHeight * 0.10;
            const parallaxY = Math.min(currentScrollY * 0.02, maxParallax);
            spaceBg.style.transform = `translate3d(0, -${parallaxY.toFixed(2)}px, 0)`;
        }
    }

    // Update sidebar state (Throttled to 150ms to save CPU/Reflows)
    if (isScrolling && (now - lastSidebarUpdate > 150)) {
        updateSidebarActiveState();
        lastSidebarUpdate = now;
    }

    lastScrollY = currentScrollY;

    // ACCESSIBILITY: Disable for users who prefer reduced motion
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) {
        if (jupiterEl && isHomePage) jupiterEl.style.display = 'none';
        animationFrameId = null;
        return;
    }

    /* ==========================================================================
       PREVIOUS SCROLL-BOUND JUPITER CODE (NULLIFIED / PRESERVED FOR REFERENCE)
       ==========================================================================
    if (isHomePage && jupiterEl && windowWidth >= 900) {
        const jupiterProgress = Math.min(Math.max(currentScrollY / maxScroll, 0), 1);
        
        const jupiterX = quadraticBezier(jupiterPath.p0.x, jupiterPath.p1.x, jupiterPath.p2.x, jupiterProgress);
        const jupiterY = quadraticBezier(jupiterPath.p0.y, jupiterPath.p1.y, jupiterPath.p2.y, jupiterProgress);

        // Dynamic scale: starts small (0.75), looms large at center (1.25), shrinks small again at end (0.75)
        const jupiterScale = (0.75 + 0.50 * Math.sin(jupiterProgress * Math.PI)) * sizeFactor;

        // Opacity: gentle cosmic transparency (starts at 0.35, rises to 0.48 at closest flyby, docks at 0.30)
        const jupiterFade = 0.35 - (0.05 * jupiterProgress) + (0.155 * Math.sin(jupiterProgress * Math.PI));

        // Continuous gentle axial rotation
        const jupiterRotation = (now * 0.008) % 360;

        jupiterEl.style.opacity = jupiterFade.toFixed(3);
        jupiterEl.style.transform = `translate3d(${jupiterX.toFixed(2)}px, ${jupiterY.toFixed(2)}px, 0) rotate(${jupiterRotation.toFixed(2)}deg) scale(${jupiterScale.toFixed(2)})`;
    }
    ========================================================================== */

    // ==========================================================================
    // DIRECTION A: UNIVERSAL CELESTIAL CLOCK ENGINE (75-MINUTE ORBITAL SWING ONE-WAY)
    // Synchronized across all pages via Universal Epoch Time (Date.now())
    // 75 minutes (4,500,000ms) one way -> 150 minutes (9,000,000ms) full to-and-fro cycle
    // 30 minutes (1,800,000ms) full 360° axial rotation
    // Fixed constant celestial scale eliminates vertical beating / throbbing
    // ==========================================================================
    const CELESTIAL_ORBIT_CYCLE_MS = 9000000;    // 150 minutes full swing (75 minutes one side)
    const CELESTIAL_ROTATION_CYCLE_MS = 1800000; // 30 minutes full 360° axial rotation

    if (jupiterEl && windowWidth >= 900) {
        const epochNow = Date.now();

        // 1. Harmonic Pendulum Progress (0.0 -> 1.0 -> 0.0)
        // Cosine wave gives natural gravitational deceleration at turnarounds
        const timeInOrbit = (epochNow % CELESTIAL_ORBIT_CYCLE_MS) / CELESTIAL_ORBIT_CYCLE_MS;
        const jupiterProgress = (1 - Math.cos(2 * Math.PI * timeInOrbit)) / 2;

        // 2. Position along curved bezier path
        const jupiterX = quadraticBezier(jupiterPath.p0.x, jupiterPath.p1.x, jupiterPath.p2.x, jupiterProgress);
        const jupiterY = quadraticBezier(jupiterPath.p0.y, jupiterPath.p1.y, jupiterPath.p2.y, jupiterProgress);

        // 3. Steady Celestial Scale (fixed majestic size: eliminates optical beating / throbbing)
        const jupiterScale = 0.85 * sizeFactor;

        // 4. Tranquil Ambient Opacity (subtle, non-intrusive backdrop)
        const jupiterFade = 0.26;

        // 5. Continuous Glacial Axial Rotation (never resets across page navigation)
        const jupiterRotation = ((epochNow % CELESTIAL_ROTATION_CYCLE_MS) / CELESTIAL_ROTATION_CYCLE_MS) * 360;

        jupiterEl.style.opacity = jupiterFade.toFixed(3);
        jupiterEl.style.transform = `translate3d(${jupiterX.toFixed(2)}px, ${jupiterY.toFixed(2)}px, 0) rotate(${jupiterRotation.toFixed(2)}deg) scale(${jupiterScale.toFixed(2)})`;
    }

    // Engine Loop Control: Continuous requestAnimationFrame loop on desktop for the Universal Clock, or while scrolling
    const isIdle = Math.abs(targetScrollY - currentScrollY) < 0.1;

    if (isIdle) {
        currentScrollY = targetScrollY;
    }

    if ((jupiterEl && windowWidth >= 900) || !isIdle) {
        animationFrameId = requestAnimationFrame(updateCinematicPhysics);
    } else {
        animationFrameId = null;
    }
}

// ======== CARD GLOW & LIFT EFFECT (GPU-Accelerated Smooth Hover) ========
function initCardGlow() {
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches || window.innerWidth <= 900) return; // Strictly desktop only

    const cards = document.querySelectorAll(CARD_SELECTOR);
    cards.forEach(card => {
        let rect = null;
        let ticking = false;

        card.addEventListener("mouseenter", () => {
            rect = card.getBoundingClientRect();
        });

        card.addEventListener("mousemove", (e) => {
            if (!ticking) {
                window.requestAnimationFrame(() => {
                    if (!rect) rect = card.getBoundingClientRect();
                    const x = e.clientX - rect.left;
                    const y = e.clientY - rect.top;
                    card.style.setProperty("--mouse-x", `${x}px`);
                    card.style.setProperty("--mouse-y", `${y}px`);
                    ticking = false;
                });
                ticking = true;
            }
        });

        card.addEventListener("mouseleave", () => {
            rect = null;
        });
    });
}

// ======== SIDEBAR SCROLL SPY ========
function updateSidebarActiveState() {
    if (!physicsCache.sidebarElements) {
        const sections = document.querySelectorAll('.reading-text h3[id], .reading-text h2[id]');
        const links = document.querySelectorAll('.sidebar-list a');
        physicsCache.sidebarElements = { sections, links };
    }
    
    const { sections, links } = physicsCache.sidebarElements;
    
    if (sections.length === 0) return;

    let currentSectionId = '';

    sections.forEach(section => {
        if (section.getBoundingClientRect().top < 200) { 
            currentSectionId = section.getAttribute('id');
        }
    });

    links.forEach(link => {
        const href = link.getAttribute('href');
        if (href && href.startsWith('#')) {
            link.classList.remove('active-link');
            if (currentSectionId && href === '#' + currentSectionId) {
                link.classList.add('active-link');
            }
        }
    });
}

// ======== MUSEUM DISPLAY INTERACTIVITY ========
function initMuseumDisplay() {
    const museumItems = document.querySelectorAll('.museum-item');
    const stageLabel = document.getElementById('stage-label');
    const stageQuote = document.getElementById('stage-quote');
    const stageContent = document.querySelector('.stage-content');
    const stageLink = document.getElementById('stage-link');

    // Exit if we're not on the homepage with the museum display
    if (!museumItems.length || !stageQuote || !stageContent || !stageLabel || !stageLink) {
        return;
    }

    const contentData = {
        essays: {
            label: "The Prose",
            quote: "\"To truly change the world, we must first change<br>the way we view education. The real test is not<br>in marksheets, but in the human beings it produces.\"",
            link: "essays/",
            color: "#81C784" // Earth Green
        },
        poems: {
            label: "The Verses",
            quote: "\"Our eyes connected; oh, it couldn't be more divine,<br>A smile was returned—can I consider that a sign?<br>But how would I talk to her? Shy am I, and that's just fine,<br>It's easy for a letter to ask someone out to dine.\"",
            link: "poems/",
            color: "#E57373" // Fire Red
        },
        fiction: {
            label: "The Tales",
            quote: "\"You signed off on the body count.<br>Math won’t wash off blood.<br>Don't hide behind patriotism now.\"",
            link: "fiction/",
            color: "#64B5F6" // Water Blue
        }
    };

    let hoverTimeout;

    museumItems.forEach(item => {
        item.addEventListener('mouseenter', () => {
            if (window.innerWidth <= 900 || window.matchMedia("(hover: none), (pointer: coarse)").matches) return; // Don't run on mobile/touch

            // Clear any pending switch to prevent rapid snapping
            clearTimeout(hoverTimeout);

            hoverTimeout = setTimeout(() => {
                const currentCategory = stageContent.dataset.activeCategory;
                const newCategory = item.dataset.category;

                if (currentCategory === newCategory) return; // Don't re-animate for the same item

                museumItems.forEach(i => i.classList.remove('active'));
                item.classList.add('active');

                const data = contentData[newCategory];

                if (data) {
                    stageContent.classList.add('stage-fade-out');

                    setTimeout(() => {
                        stageLabel.textContent = data.label;
                        stageLabel.style.color = data.color;
                        stageQuote.innerHTML = data.quote;
                        stageLink.href = data.link;
                        stageContent.dataset.activeCategory = newCategory;
                        stageContent.style.borderColor = `${data.color}55`;
                        stageContent.style.boxShadow = `0 14px 40px rgba(0, 0, 0, 0.75), 0 0 25px ${data.color}25`;
                        stageContent.classList.remove('stage-fade-out');
                    }, 300); // Match CSS transition duration
                }
            }, 50); // 50ms delay to debounce accidental hovers
        });
    });

    // Set initial state
    const initialCategory = 'essays';
    stageContent.dataset.activeCategory = initialCategory;
    const initialItem = document.querySelector(`.museum-item[data-category="${initialCategory}"]`);
    if (initialItem) initialItem.classList.add('active');
    stageLabel.style.color = contentData[initialCategory].color;
    stageContent.style.borderColor = `${contentData[initialCategory].color}55`;
    stageContent.style.boxShadow = `0 14px 40px rgba(0, 0, 0, 0.75), 0 0 25px ${contentData[initialCategory].color}25`;
}

// Immediately compute initial celestial coordinates & physics on script load (prevents any visual flash)
updateCinematicPhysics(performance.now());

// ========== GLOBAL INITIALIZATION & MOBILE MENU ==========
document.addEventListener("DOMContentLoaded", () => {
    updateCinematicPhysics(performance.now());
    initCardGlow(); 
    updateSidebarActiveState();
    initReadingFeatures(); // Initialize Reading Time & Share
    initBackToTop(); // Initialize Back to Top button
    initMobileQuickIndex(); // Initialize Mobile Quick Index/Top Companion
    initMuseumDisplay(); // Initialize Museum Display
    initMobileJumpStrip(); // Initialize Mobile Category Jump Strip
    initSubscribeForm(); // Initialize Homepage Subscribe
    setupArchiveComingSoon(); // Initialize Selective Archive Toggle

    // Global intercept for '#' links to prevent jumping to top
    document.addEventListener('click', (e) => {
        const anchor = e.target.closest('a');
        if (anchor && anchor.getAttribute('href') === '#') {
            e.preventDefault();
        }
    });

    const toggle = document.querySelector(".menu-toggle");
    const mobileMenu = document.getElementById("mobileMenu");

    if (toggle && mobileMenu) {
        toggle.addEventListener("click", (e) => {
            e.stopPropagation(); 
            const isFlex = mobileMenu.style.display === "flex";
            mobileMenu.style.display = isFlex ? "none" : "flex";
        });

        document.addEventListener("click", (e) => {
            if (mobileMenu.style.display === "flex" && !mobileMenu.contains(e.target)) {
                mobileMenu.style.display = "none";
            }
        });

        mobileMenu.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => {
                mobileMenu.style.display = "none";
            });
        });
    }
});

// ========== CONTENT PROTECTION & TOUCH INTERACTION FIX ==========
// 1. Context Menu Handling:
// Protect literary works while allowing native copy menu on policy/legal pages and form inputs
document.addEventListener('contextmenu', function(e) {
    if (e.target.closest('.policy-card, .policy-text, .policy-section, .legal-hub-container, body.legal-page, body.policy-page, input, textarea, [contenteditable="true"]')) {
        return; // Allow native context menu / copy menu on policy and legal pages
    }
    e.preventDefault();
});

// 2. Strict Selection Protection for Literary Works (Essays, Poems, Fiction):
document.addEventListener('selectstart', function(e) {
    // Only allow selection on Policy & Legal pages and interactive inputs
    if (e.target.closest('.policy-card, .policy-text, .policy-section, .legal-hub-container, body.legal-page, body.policy-page, input, textarea, [contenteditable="true"]')) {
        return true;
    }
    // Block selection everywhere else (essays, poems, fiction, cards, homepage)
    e.preventDefault();
    return false;
});

document.addEventListener('copy', function(e) {
    // Allow copy on policy/legal text and form inputs only
    if (e.target.closest('.policy-card, .policy-text, .policy-section, .legal-hub-container, body.legal-page, body.policy-page, input, textarea, [contenteditable="true"]')) {
        return;
    }
    // Block copy on literary pieces
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 0) {
        e.preventDefault();
    }
});

// 3. Mobile Single-Tap Word Selection Prevention (Preserving Long-Press Selection):
// Tapping a word on policy/patronage pages deselects it, while holding (long press >= 350ms) preserves selection handles
(function initTouchSelectionFix() {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let isTouchActive = false;

    document.addEventListener('touchstart', function(e) {
        if (e.touches && e.touches.length === 1) {
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
            touchStartTime = Date.now();
            isTouchActive = true;
        }
    }, { passive: true });

    document.addEventListener('touchend', function(e) {
        if (!isTouchActive) return;
        isTouchActive = false;

        const touchDuration = Date.now() - touchStartTime;
        let deltaX = 0;
        let deltaY = 0;
        if (e.changedTouches && e.changedTouches.length > 0) {
            deltaX = Math.abs(e.changedTouches[0].clientX - touchStartX);
            deltaY = Math.abs(e.changedTouches[0].clientY - touchStartY);
        }

        // Quick single tap: duration < 350ms and finger barely moved (< 10px)
        if (touchDuration < 350 && deltaX < 10 && deltaY < 10) {
            // Never interfere with form inputs, textareas, or buttons
            if (e.target.closest('input, textarea, [contenteditable="true"], select, a, button')) {
                return;
            }

            // If a quick single tap caused a word to be highlighted/selected on mobile, deselect it
            setTimeout(function() {
                const sel = window.getSelection();
                if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
                    sel.removeAllRanges();
                }
            }, 10);
            setTimeout(function() {
                const sel = window.getSelection();
                if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
                    sel.removeAllRanges();
                }
            }, 50);
        }
        // If duration >= 350ms, the user held down their finger (long press).
        // Standard mobile long-press selection is completely preserved!
    }, { passive: true });
})();

// ======== ARCHIVE COMING SOON TOGGLE ========
function setupArchiveComingSoon() {
    // Only target archives that explicitly need to be hidden
    const archiveSection = document.querySelector('.content-archive.requires-toggle');
    if (!archiveSection) return;

    // 1. Enable Coming Soon Mode (Hides cards via CSS class)
    archiveSection.classList.add('coming-soon-mode');

    // 2. Create UI Elements (Arrow & Message)
    const container = document.createElement('div');
    container.className = 'archive-toggle-container';

    const btn = document.createElement('button');
    btn.className = 'archive-toggle-btn';
    btn.innerHTML = '<i class="fa-solid fa-chevron-down"></i>';
    btn.setAttribute('aria-label', 'Show Status');

    const msg = document.createElement('div');
    msg.className = 'archive-message';
    msg.innerHTML = '<p>Coming Soon</p>';

    // 3. Assemble and Inject
    container.appendChild(btn);
    container.appendChild(msg);
    archiveSection.appendChild(container);

    // 4. Interaction Logic
    btn.addEventListener('click', () => {
        btn.classList.toggle('active');
        msg.classList.toggle('visible');
    });
}

// ======== READING FEATURES (Time & Share) ========
function initReadingFeatures() {
    // 1. Calculate Reading Time
    const articleText = document.querySelector('.reading-text');
    const timeDisplays = document.querySelectorAll('.sidebar-reading-time, .mobile-reading-time');
    
    if (articleText && timeDisplays.length > 0) {
        const text = articleText.innerText;
        const wpm = 200; // Average reading speed
        const words = text.trim().split(/\s+/).length;
        const time = Math.ceil(words / wpm);
        timeDisplays.forEach(display => {
            display.innerHTML = `<i class="fa-regular fa-clock"></i> ${time} min read`;
        });
    }

    // 2. Share Button Logic
    const shareBtn = document.getElementById('sidebar-share-btn');
    if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
            const url = window.location.href;
            let success = false;

            // 1. Try Modern API
            if (navigator.clipboard && navigator.clipboard.writeText) {
                try {
                    await navigator.clipboard.writeText(url);
                    success = true;
                } catch (err) {
                    // console.log('Clipboard API failed, trying fallback...');
                }
            }

            // 2. Fallback for Mobile/Non-Secure Contexts
            if (!success) {
                try {
                    const textArea = document.createElement("textarea");
                    textArea.value = url;
                    textArea.style.position = "fixed"; // Avoid scrolling to bottom
                    textArea.style.left = "-9999px";
                    document.body.appendChild(textArea);
                    textArea.focus();
                    textArea.select();
                    success = document.execCommand('copy');
                    document.body.removeChild(textArea);
                } catch (err) {
                    // console.error('Fallback failed', err);
                }
            }

            // 3. Show Feedback
            if (success) {
                const originalHTML = shareBtn.innerHTML;
                shareBtn.innerHTML = '<i class="fa-solid fa-check"></i> Link Copied';
                shareBtn.classList.add('copied');
                setTimeout(() => {
                    shareBtn.innerHTML = originalHTML;
                    shareBtn.classList.remove('copied');
                }, 2000);
            }
        });
    }
}

// ======== BACK TO TOP BUTTON ========
function initBackToTop() {
    const backToTopBtn = document.getElementById('back-to-top');
    const footer = document.querySelector('footer');

    if (!backToTopBtn || !footer) return; // Only run on pages where both elements exist

    const buttonBottomMargin = 32; // 2rem margin

    window.addEventListener('scroll', () => {
        const footerTop = footer.offsetTop;
        const scrollBottom = window.scrollY + window.innerHeight;

        // Show/hide button
        if (window.scrollY > window.innerHeight / 2) {
            backToTopBtn.classList.add('visible');
        } else {
            backToTopBtn.classList.remove('visible');
        }

        // Adjust position to avoid footer overlap
        if (scrollBottom > footerTop) {
            backToTopBtn.style.bottom = `${scrollBottom - footerTop + buttonBottomMargin}px`;
        } else {
            backToTopBtn.style.bottom = `${buttonBottomMargin}px`;
        }
    }, { passive: true });
    
    backToTopBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
}

// ======== MOBILE QUICK INDEX COMPANION ========
function initMobileQuickIndex() {
    const sidebar = document.querySelector('.reading-sidebar');
    const readingMain = document.querySelector('.reading-main');
    if (!sidebar || !readingMain) return;

    let quickBtn = document.getElementById('mobileQuickIndexBtn');
    if (!quickBtn) {
        quickBtn = document.createElement('button');
        quickBtn.id = 'mobileQuickIndexBtn';
        quickBtn.className = 'mobile-quick-index-btn';
        quickBtn.setAttribute('aria-label', 'Jump to Index');
        quickBtn.innerHTML = '<i class="fa-solid fa-list-ul"></i> <span class="btn-text">Index</span>';
        quickBtn.style.opacity = '0';
        quickBtn.style.pointerEvents = 'none';
        quickBtn.style.transform = 'translateY(15px)';
        document.body.appendChild(quickBtn);
    }

    const updateVisibility = () => {
        if (window.innerWidth >= 900) {
            quickBtn.style.opacity = '0';
            quickBtn.style.pointerEvents = 'none';
            return;
        }

        const scrollY = window.scrollY || document.documentElement.scrollTop;
        const sidebarRect = sidebar.getBoundingClientRect();
        
        // Show only while actively reading the body text (after passing the hero, and before reaching the sidebar)
        const isPastHero = scrollY > 220;
        const isBeforeSidebar = sidebarRect.top > window.innerHeight * 0.85;

        if (isPastHero && isBeforeSidebar) {
            quickBtn.style.opacity = '1';
            quickBtn.style.pointerEvents = 'auto';
            quickBtn.style.transform = 'translateY(0)';
        } else {
            // Fade out cleanly at the bottom so there is NEVER a duplicate "Top" button next to back-to-top
            quickBtn.style.opacity = '0';
            quickBtn.style.pointerEvents = 'none';
            quickBtn.style.transform = 'translateY(15px)';
        }
    };

    window.addEventListener('scroll', updateVisibility, { passive: true });
    window.addEventListener('resize', updateVisibility, { passive: true });
    updateVisibility();

    quickBtn.addEventListener('click', () => {
        sidebar.scrollIntoView({ behavior: 'smooth' });
    });
}

// ======== MOBILE EDITORIAL JUMP STRIP ========
function initMobileJumpStrip() {
    const jumpPills = document.querySelectorAll('.mobile-jump-pill');
    if (!jumpPills.length) return;

    jumpPills.forEach(pill => {
        pill.addEventListener('click', (e) => {
            const targetId = pill.getAttribute('data-target');
            const targetEl = document.getElementById(targetId);
            if (!targetEl) return;
            e.preventDefault();
            const ribbon = document.querySelector('.ribbon');
            const ribbonH = ribbon ? ribbon.offsetHeight : 56;
            const targetTop = targetEl.getBoundingClientRect().top + window.scrollY - ribbonH - 12;
            window.scrollTo({
                top: targetTop,
                behavior: 'smooth'
            });
        });
    });
}

// ======== NEWSLETTER SUBSCRIBE FORM (EmailOctopus) ========
function initSubscribeForm() {
    const forms = document.querySelectorAll('form[target="hidden_iframe"]');

    forms.forEach(form => {
        let interactionTime = 0;

        const markInteraction = (e) => {
            if (e && e.isTrusted === false) return;

            if (interactionTime === 0) {
                interactionTime = Date.now();
                if (!form.getAttribute('action') && form.dataset.action) {
                    form.setAttribute('action', form.dataset.action);
                }
            }
        };

        form.addEventListener('focusin', markInteraction);
        form.addEventListener('input', markInteraction);
        form.addEventListener('mouseenter', markInteraction);
        form.addEventListener('touchstart', markInteraction, { passive: true });

        form.addEventListener('submit', (e) => {
            const botTrap = form.querySelector('input[name="b_name"]');
            const isBot = (botTrap && botTrap.value !== "") || (interactionTime === 0) || (e.isTrusted === false);

            if (isBot) {
                e.preventDefault();
            } else {
                if (!form.getAttribute('action') && form.dataset.action) {
                    form.setAttribute('action', form.dataset.action);
                }
            }

            const btn = form.querySelector('button[type="submit"]');
            if (btn) btn.innerHTML = "Joining...";

            setTimeout(() => {
                form.style.transition = 'opacity 0.4s ease';
                form.style.opacity = '0';

                setTimeout(() => {
                    form.style.display = 'none';
                    form.reset();

                    const successMessage = form.nextElementSibling;
                    if (successMessage) {
                        const isFooter = form.classList.contains('footer-subscribe-form');
                        successMessage.style.display = isFooter ? 'block' : 'flex';

                        successMessage.style.opacity = '0';
                        successMessage.style.transition = 'opacity 0.8s ease';
                        successMessage.style.position = 'relative';
                        successMessage.style.transform = 'scale(1)';

                        void successMessage.offsetWidth;

                        successMessage.style.opacity = '1';
                    }
                }, 400);
            }, 1000);
        });
    });
}

// =========================================
// ACCESSIBILITY & VIEWPORT ZOOM CONTROL
// Prevents accidental trackpad/mouse-wheel zoom distortion while keeping Ctrl + '+' / '-' keyboard zoom
// =========================================
window.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
        e.preventDefault();
    }
}, { passive: false });

window.addEventListener('gesturestart', (e) => {
    e.preventDefault();
});
