// YouTube - Freeze Recommended Videos to 20 max
// For Enhancer for YouTube extension
// Prevents infinite scroll by setting max-height based on first 20 videos

(function () {
  'use strict';

  const LIMIT = 20;
  const VIDEO_SEL = 'ytd-compact-video-renderer, ytd-compact-radio-renderer, ytd-grid-video-renderer, ytd-compact-playlist-renderer';

  // Calculate pixel height for the first LIMIT visible items
  function computeLimitHeight(container) {
    const items = Array.from(container.querySelectorAll(VIDEO_SEL));
    let total = 0;
    for (let i = 0; i < Math.min(LIMIT, items.length); i++) {
      const rect = items[i].getBoundingClientRect();
      total += (rect.height || 100); // fallback height per item
    }
    if (total === 0) total = container.clientHeight || 2000;
    return Math.ceil(total);
  }

  // Remove items beyond the limit
  function removeExtraItems(container) {
    const items = container.querySelectorAll(VIDEO_SEL);
    if (items.length > LIMIT) {
      for (let i = LIMIT; i < items.length; i++) {
        try { items[i].remove(); } catch (e) {}
      }
      return true;
    }
    return false;
  }

  // Attach freeze logic to the section
  function attachFreezeToSection(sectionElem) {
    if (!sectionElem) return;

    const container = sectionElem.querySelector('#contents') || sectionElem;
    if (!container || container.__ytRelatedFrozen) return;
    
    container.__ytRelatedFrozen = true;

    // Set max-height and hide overflow based on first LIMIT items
    try {
      const height = computeLimitHeight(container);
      container.style.overflow = 'hidden';
      container.style.maxHeight = height + 'px';
      console.log(`YouTube limiter: Set max-height to ${height}px for ${LIMIT} videos`);
    } catch (e) {
      console.error('Failed to set height:', e);
    }

    // Initial cleanup - remove anything already past the limit
    removeExtraItems(container);

    // Observe future insertions and remove video nodes immediately
    const observer = new MutationObserver(mutations => {
      for (const mutation of mutations) {
        if (!mutation.addedNodes || mutation.addedNodes.length === 0) continue;
        
        for (const node of mutation.addedNodes) {
          try {
            if (node.nodeType !== 1) continue;
            
            // If added node itself is a video element
            if (node.matches && node.matches(VIDEO_SEL)) {
              const currentCount = container.querySelectorAll(VIDEO_SEL).length;
              if (currentCount > LIMIT) {
                node.remove();
                continue;
              }
            }
            
            // If added node contains video elements, trim inside
            if (node.querySelectorAll) {
              const foundVideos = node.querySelectorAll(VIDEO_SEL);
              if (foundVideos && foundVideos.length) {
                const currentCount = container.querySelectorAll(VIDEO_SEL).length;
                let allowed = LIMIT - currentCount;
                
                if (allowed <= 0) {
                  foundVideos.forEach(video => {
                    try { video.remove(); } catch (e) {}
                  });
                } else if (foundVideos.length > allowed) {
                  for (let i = allowed; i < foundVideos.length; i++) {
                    try { foundVideos[i].remove(); } catch (e) {}
                  }
                }
              }
            }
            
            // Final safety: if after insertion there are > LIMIT, remove extras
            removeExtraItems(container);
          } catch (e) {}
        }
      }
    });

    observer.observe(container, { childList: true, subtree: true });

    // Store references for cleanup
    container.__ytRelatedMO = observer;
    window.__ytRelatedContainer = container;
  }

  // Find the recommended videos section
  function findRelatedSection() {
    const root = document.querySelector('ytd-watch-next-secondary-results-renderer') || 
                 document.querySelector('#secondary');
    if (!root) return null;
    
    const sections = Array.from(root.querySelectorAll('ytd-item-section-renderer'));
    // Usually 2nd section is related videos
    if (sections.length >= 2) return sections[1];
    if (sections.length === 1) return sections[0];
    
    // Fallback: try any direct contents container
    const alt = root.querySelector('#contents');
    return alt || null;
  }

  // Remove previous observer/styles (on SPA navigation)
  function resetPrevious() {
    try {
      const prev = window.__ytRelatedContainer;
      if (prev) {
        if (prev.__ytRelatedMO) {
          try { prev.__ytRelatedMO.disconnect(); } catch (e) {}
        }
        try {
          prev.style.overflow = '';
          prev.style.maxHeight = '';
        } catch (e) {}
        delete prev.__ytRelatedMO;
        delete prev.__ytRelatedFrozen;
      }
      delete window.__ytRelatedContainer;
    } catch (e) {}
  }

  // Attempt to install freeze; returns true if installed
  function tryInstallOnce() {
    const section = findRelatedSection();
    if (!section) return false;
    attachFreezeToSection(section);
    return true;
  }

  // Keep trying until found
  let tries = 0;
  const installer = setInterval(() => {
    if (tryInstallOnce()) {
      clearInterval(installer);
      console.log('YouTube video limiter: Successfully installed');
      return;
    }
    tries++;
    if (tries > 30) {
      clearInterval(installer);
      console.log('YouTube video limiter: Gave up after 30 attempts');
    }
  }, 1000);

  // Re-apply on YouTube SPA navigation
  window.addEventListener('yt-navigate-finish', () => {
    setTimeout(() => {
      resetPrevious();
      
      // Short retry loop after navigation
      let tries2 = 0;
      const navInstaller = setInterval(() => {
        if (tryInstallOnce()) {
          clearInterval(navInstaller);
          console.log('YouTube video limiter: Re-installed after navigation');
        }
        tries2++;
        if (tries2 > 20) clearInterval(navInstaller);
      }, 700);
    }, 600); // Small delay to let YouTube rebuild sidebar
  });

  // Cleanup on unload
  window.addEventListener('beforeunload', () => {
    try { resetPrevious(); } catch (e) {}
  });

})();