// WhatsApp Auto Reply Bot — Content Script
// Injects automation features into WhatsApp Web for smart auto-replies
// Monitors conversations and provides intelligent response suggestions

(function () {
  'use strict';

  const PROCESSED_ATTR = 'data-whatsapp-bot-processed';
  const BUTTON_CLASS = 'wab-reply-btn';
  const MODAL_CLASS = 'wab-modal';
  const OVERLAY_CLASS = 'wab-overlay';
  let activeModal = null;
  let cooldown = false;

  // Debug mode — set to true to see console logs
  const DEBUG = false;
  function log(...args) {
    if (DEBUG) console.log('[WhatsAppBot]', ...args);
  }

  // =====================================================
  // 1. MUTATION OBSERVER — watch for new messages loading
  // =====================================================
  function init() {
    log('Initializing WhatsApp Bot — scanning for conversations...');
    processExistingPosts();

    const observer = new MutationObserver((mutations) => {
      let shouldProcess = false;
      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          shouldProcess = true;
          break;
        }
      }
      if (shouldProcess) {
        clearTimeout(init._debounce);
        init._debounce = setTimeout(processExistingPosts, 600);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    log('MutationObserver active — watching for new messages.');
  }

  // =====================================================
  // 2. FIND AND PROCESS POSTS
  // =====================================================
  function processExistingPosts() {
    const posts = findAllPosts();
    log(`Found ${posts.length} messages on page.`);

    let injected = 0;
    posts.forEach(post => {
      if (post.getAttribute(PROCESSED_ATTR)) return;
      post.setAttribute(PROCESSED_ATTR, 'true');
      const success = injectReplyButton(post);
      if (success) injected++;
    });

    if (injected > 0) {
      log(`Injected AI Reply button into ${injected} new messages.`);
    }
  }

  function findAllPosts() {
    // Strategy 1: Known LinkedIn class patterns (may break on updates)
    let posts = document.querySelectorAll([
      '.feed-shared-update-v2',
      '[data-urn*="urn:li:activity"]',
      '[data-urn*="urn:li:ugcPost"]',
      '.occludable-update',
      '[data-id*="urn:li:activity"]',
      '[data-id*="urn:li:ugcPost"]'
    ].join(','));

    if (posts.length > 0) {
      log(`Strategy 1 (class/data-urn selectors): found ${posts.length} posts`);
      return Array.from(posts);
    }

    // Strategy 2: Look for elements with data-urn that look like posts
    posts = document.querySelectorAll('[data-urn]');
    const filtered = Array.from(posts).filter(el => {
      const urn = el.getAttribute('data-urn') || '';
      return urn.includes('activity') || urn.includes('ugcPost');
    });
    if (filtered.length > 0) {
      log(`Strategy 2 (any data-urn with activity/ugcPost): found ${filtered.length} posts`);
      return filtered;
    }

    // Strategy 3: Find action bars first, then walk up to post containers
    // This is the most resilient approach — find Like/Comment buttons and trace to their post
    const actionBars = findAllActionBars();
    if (actionBars.length > 0) {
      log(`Strategy 3 (reverse from action bars): found ${actionBars.length} posts`);
      const postContainers = [];
      for (const bar of actionBars) {
        // Walk up the DOM to find a reasonable post container
        const container = findPostContainerFromActionBar(bar);
        if (container && !postContainers.includes(container)) {
          postContainers.push(container);
        }
      }
      return postContainers;
    }

    log('No posts found with any strategy.');
    return [];
  }

  // =====================================================
  // 3. FIND ACTION BARS (the Like/Comment/Repost row)
  // =====================================================
  function findAllActionBars() {
    const bars = [];

    // Approach A: Find buttons by aria-label
    const allButtons = document.querySelectorAll('button');
    const likeButtons = [];

    for (const btn of allButtons) {
      const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
      const text = (btn.textContent || '').trim().toLowerCase();
      const svg = btn.querySelector('svg, [data-icon]');

      // Match "Like" or "React" buttons — these are always in the action bar
      if (
        ariaLabel.includes('like') ||
        ariaLabel.includes('react') ||
        ariaLabel === 'open reactions menu' ||
        (text === 'like' && svg) ||
        (text.startsWith('like') && text.length < 15 && svg)
      ) {
        likeButtons.push(btn);
      }
    }

    for (const likeBtn of likeButtons) {
      // The action bar is the parent container holding Like + Comment + Repost
      let candidate = likeBtn.parentElement;
      // Walk up a few levels to find the container that has multiple action buttons
      for (let i = 0; i < 5 && candidate; i++) {
        const btns = candidate.querySelectorAll('button');
        const btnTexts = Array.from(btns).map(b =>
          ((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).toLowerCase()
        );
        const hasLike = btnTexts.some(t => t.includes('like') || t.includes('react'));
        const hasComment = btnTexts.some(t => t.includes('comment'));
        const hasRepost = btnTexts.some(t => t.includes('repost') || t.includes('share'));

        if (hasLike && (hasComment || hasRepost) && btns.length >= 2 && btns.length <= 10) {
          if (!bars.includes(candidate)) {
            bars.push(candidate);
          }
          break;
        }
        candidate = candidate.parentElement;
      }
    }

    return bars;
  }

  function findActionBarForPost(postElement) {
    // Try known class-based selectors first
    const knownSelectors = [
      '.social-actions-bar',
      '.feed-shared-social-action-bar',
      '[class*="social-action-bar"]',
      '[class*="social-actions"]'
    ];

    for (const sel of knownSelectors) {
      const bar = postElement.querySelector(sel);
      if (bar) return bar;
    }

    // Heuristic: find a container inside this post that has Like + Comment buttons
    const allButtons = postElement.querySelectorAll('button');
    const likeButtons = [];

    for (const btn of allButtons) {
      const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
      const text = (btn.textContent || '').trim().toLowerCase();
      if (
        ariaLabel.includes('like') ||
        ariaLabel.includes('react') ||
        ariaLabel === 'open reactions menu' ||
        (text === 'like' && btn.querySelector('svg'))
      ) {
        likeButtons.push(btn);
      }
    }

    for (const likeBtn of likeButtons) {
      let candidate = likeBtn.parentElement;
      for (let i = 0; i < 5 && candidate && postElement.contains(candidate); i++) {
        const btns = candidate.querySelectorAll('button');
        if (btns.length >= 2 && btns.length <= 10) {
          const btnTexts = Array.from(btns).map(b =>
            ((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).toLowerCase()
          );
          const hasComment = btnTexts.some(t => t.includes('comment'));
          if (hasComment) {
            return candidate;
          }
        }
        candidate = candidate.parentElement;
      }
    }

    // Last resort: find div/span that contains "Like" + "Comment" text
    const containers = postElement.querySelectorAll('div, ul, span');
    for (const el of containers) {
      // Only check direct children buttons, not deeply nested
      const directBtns = el.querySelectorAll(':scope > button, :scope > span > button, :scope > div > button');
      if (directBtns.length >= 2 && directBtns.length <= 8) {
        const text = el.textContent.toLowerCase();
        if (text.includes('like') && text.includes('comment')) {
          return el;
        }
      }
    }

    return null;
  }

  function findPostContainerFromActionBar(actionBar) {
    // Walk up from the action bar to find a substantial post container
    let el = actionBar.parentElement;
    for (let i = 0; i < 10 && el && el !== document.body; i++) {
      // A post container is usually a relatively large element
      const rect = el.getBoundingClientRect();
      if (rect.height > 150 && rect.width > 300) {
        // Check it has some text content beyond just buttons
        const textLength = (el.innerText || '').length;
        if (textLength > 50) {
          return el;
        }
      }
      el = el.parentElement;
    }
    // Fallback: just go up 5 levels
    el = actionBar;
    for (let i = 0; i < 5 && el.parentElement; i++) {
      el = el.parentElement;
    }
    return el;
  }

  // =====================================================
  // 4. INJECT REPLY BUTTON
  // =====================================================
  function injectReplyButton(postElement) {
    const actionBar = findActionBarForPost(postElement);

    if (!actionBar) {
      log('Could not find action bar for a post, skipping.');
      return false;
    }

    // Don't inject if already has our button
    if (actionBar.querySelector(`.${BUTTON_CLASS}`)) return false;

    const btn = document.createElement('button');
    btn.className = BUTTON_CLASS;
    btn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
      <span>Smart Reply</span>
    `;
    btn.title = 'Generate smart auto-reply suggestions';

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleReplyClick(postElement, btn);
    });

    actionBar.appendChild(btn);
    return true;
  }

  // =====================================================
  // 5. HANDLE REPLY BUTTON CLICK
  // =====================================================
  async function handleReplyClick(postElement, btn) {
    if (cooldown) {
      showToast('Please wait a moment before generating again.');
      return;
    }

    // Close any existing modal
    closeModal();

    // Extract post content
    const { text: postContent, author: authorName } = extractPostContent(postElement);

    if (!postContent || postContent.trim().length < 10) {
      showToast('Could not extract enough message content to generate a reply.');
      log('Message content too short or empty:', postContent);
      return;
    }

    log('Extracted message content:', postContent.substring(0, 100) + '...');
    log('Sender:', authorName);

    // Show loading modal
    showLoadingModal(btn);

    // Set cooldown
    cooldown = true;
    setTimeout(() => { cooldown = false; }, 2500);

    try {
      // Send to service worker
      const response = await chrome.runtime.sendMessage({
        type: 'GENERATE_REPLIES',
        postContent,
        authorName
      });

      if (response.success && response.replies.length > 0) {
        closeModal();
        showReplyPicker(postElement, response.replies, btn, response.postSummary || '');
      } else {
        closeModal();
        showToast(response.error || 'Failed to generate replies. Try again.');
      }
    } catch (error) {
      closeModal();
      showToast('Error: ' + (error.message || 'Connection failed. Is the API key set?'));
      log('Error:', error);
    }
  }

  // =====================================================
  // 6. EXTRACT POST CONTENT
  // =====================================================
  function extractPostContent(postElement) {
    let text = '';
    let author = '';

    // ---- Extract author name ----
    // Strategy A: Known selectors
    const authorSelectors = [
      '.feed-shared-actor__name span[aria-hidden="true"]',
      '.update-components-actor__name span[aria-hidden="true"]',
      '[class*="actor__name"] span[aria-hidden="true"]',
      '[class*="actor__name"] span',
      'a[class*="actor"] span[aria-hidden="true"]'
    ];

    for (const sel of authorSelectors) {
      const el = postElement.querySelector(sel);
      if (el && el.textContent.trim().length > 1) {
        author = el.textContent.trim();
        break;
      }
    }

    // Strategy B: Find the first prominent link near the top (author's profile link)
    if (!author) {
      const links = postElement.querySelectorAll('a[href*="/in/"]');
      for (const link of links) {
        const spanText = link.querySelector('span')?.textContent?.trim();
        if (spanText && spanText.length > 2 && spanText.length < 60 && !spanText.includes('http')) {
          author = spanText;
          break;
        }
      }
    }

    // ---- Extract post text ----
    // Strategy A: Known text container selectors
    const textSelectors = [
      '.feed-shared-text',
      '.feed-shared-update-v2__description',
      '.update-components-text',
      '[class*="update-components-text"]',
      '[class*="feed-shared-text"]',
      '.break-words',
      '[data-test-id="main-feed-activity-card__commentary"]'
    ];

    for (const sel of textSelectors) {
      const containers = postElement.querySelectorAll(sel);
      containers.forEach(container => {
        const content = container.innerText || container.textContent;
        if (content && content.trim().length > text.length) {
          text = content.trim();
        }
      });
    }

    // Strategy B: Find the largest <span> or <div> text block that looks like post content
    if (!text || text.length < 20) {
      const candidates = postElement.querySelectorAll('span.break-words, div.break-words, span[dir="ltr"], div[dir="ltr"]');
      for (const el of candidates) {
        const t = (el.innerText || el.textContent || '').trim();
        if (t.length > text.length && t.length > 30) {
          text = t;
        }
      }
    }

    // Strategy C: Walk through all text nodes and find the biggest coherent block
    if (!text || text.length < 20) {
      const walker = document.createTreeWalker(
        postElement,
        NodeFilter.SHOW_ELEMENT,
        {
          acceptNode: (node) => {
            const tag = node.tagName.toLowerCase();
            // Skip buttons, links that look like actions, small elements
            if (tag === 'button' || tag === 'time') return NodeFilter.FILTER_REJECT;
            const text = (node.innerText || '').trim();
            if (text.length > 50 && text.length < 5000) return NodeFilter.FILTER_ACCEPT;
            return NodeFilter.FILTER_SKIP;
          }
        }
      );

      let bestNode = null;
      let bestLen = 0;

      while (walker.nextNode()) {
        const node = walker.currentNode;
        const t = (node.innerText || '').trim();
        // Prefer nodes that don't contain too many child buttons (those are action bars)
        const buttonCount = node.querySelectorAll('button').length;
        if (t.length > bestLen && buttonCount < 3) {
          bestLen = t.length;
          bestNode = node;
        }
      }

      if (bestNode) {
        text = bestNode.innerText.trim();
      }
    }

    // Strategy D: Ultimate fallback — get the longest text segment from the post
    if (!text || text.length < 20) {
      const allElements = postElement.querySelectorAll('span, p, div');
      let longestText = '';
      allElements.forEach(el => {
        const t = (el.innerText || el.textContent || '').trim();
        const lc = t.toLowerCase();
        // Skip action bar text, timestamps, "see more", etc.
        if (
          t.length > longestText.length &&
          t.length > 30 &&
          !lc.match(/^(like|comment|repost|send|share|follow|see more|show more)/) &&
          el.querySelectorAll('button').length < 2
        ) {
          longestText = t;
        }
      });
      if (longestText.length > text.length) {
        text = longestText;
      }
    }

    return { text, author };
  }

  // =====================================================
  // 7. REPLY PICKER MODAL
  // =====================================================
  function showReplyPicker(postElement, replies, anchorBtn, postSummary) {
    const overlay = document.createElement('div');
    overlay.className = OVERLAY_CLASS;
    overlay.addEventListener('click', closeModal);

    const modal = document.createElement('div');
    modal.className = MODAL_CLASS;

    // Header
    const header = document.createElement('div');
    header.className = 'lrg-modal-header';
    header.innerHTML = `
      <div class="lrg-modal-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
        </svg>
        <span>Pick a reply</span>
      </div>
      <button class="lrg-modal-close" title="Close">✕</button>
    `;
    header.querySelector('.lrg-modal-close').addEventListener('click', closeModal);
    modal.appendChild(header);

    // Post summary section (beginner-friendly explanation)
    if (postSummary && postSummary.length > 0) {
      const summarySection = document.createElement('div');
      summarySection.className = 'lrg-post-summary';

      const summaryHeader = document.createElement('div');
      summaryHeader.className = 'lrg-post-summary-header';
      summaryHeader.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        <span>Message context</span>
      `;

      const summaryText = document.createElement('p');
      summaryText.className = 'lrg-post-summary-text';
      summaryText.textContent = postSummary;

      summarySection.appendChild(summaryHeader);
      summarySection.appendChild(summaryText);
      modal.appendChild(summarySection);
    }

    // Section label for replies
    const repliesLabel = document.createElement('div');
    repliesLabel.className = 'lrg-section-label';
    repliesLabel.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="1 4 1 10 7 10"></polyline>
        <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
      </svg>
      <span>Smart reply suggestions</span>
    `;
    modal.appendChild(repliesLabel);

    // Reply options
    const list = document.createElement('div');
    list.className = 'lrg-reply-list';

    replies.forEach((reply, index) => {
      const item = document.createElement('div');
      item.className = 'lrg-reply-item';
      item.style.animationDelay = `${index * 0.07}s`;

      const text = document.createElement('p');
      text.className = 'lrg-reply-text';
      text.textContent = reply;

      const useBtn = document.createElement('button');
      useBtn.className = 'lrg-use-btn';
      useBtn.textContent = 'Use this';
      useBtn.addEventListener('click', () => {
        injectComment(postElement, reply);
        closeModal();
      });

      item.appendChild(text);
      item.appendChild(useBtn);
      list.appendChild(item);
    });

    modal.appendChild(list);

    // Regenerate button
    const footer = document.createElement('div');
    footer.className = 'lrg-modal-footer';
    const regenBtn = document.createElement('button');
    regenBtn.className = 'lrg-regen-btn';
    regenBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="23 4 23 10 17 10"></polyline>
        <polyline points="1 20 1 14 7 14"></polyline>
        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
      </svg>
      <span>Regenerate</span>
    `;
    regenBtn.addEventListener('click', () => {
      closeModal();
      handleReplyClick(postElement, anchorBtn);
    });
    footer.appendChild(regenBtn);
    modal.appendChild(footer);

    document.body.appendChild(overlay);
    document.body.appendChild(modal);
    activeModal = { modal, overlay };

    // Position modal near the button
    requestAnimationFrame(() => {
      positionModal(modal, anchorBtn);
      modal.classList.add('lrg-modal--visible');
      overlay.classList.add('lrg-overlay--visible');
    });
  }

  function positionModal(modal, anchor) {
    const rect = anchor.getBoundingClientRect();
    const modalRect = modal.getBoundingClientRect();

    let top = rect.bottom + window.scrollY + 8;
    let left = rect.left + window.scrollX;

    // Keep within viewport horizontally
    if (left + modalRect.width > window.innerWidth - 16) {
      left = window.innerWidth - modalRect.width - 16;
    }
    if (left < 16) left = 16;

    // If modal would go below viewport, show above
    if (rect.bottom + modalRect.height + 16 > window.innerHeight) {
      top = rect.top + window.scrollY - modalRect.height - 8;
    }

    modal.style.top = `${top}px`;
    modal.style.left = `${left}px`;
  }

  // =====================================================
  // 8. LOADING MODAL
  // =====================================================
  function showLoadingModal(anchorBtn) {
    const overlay = document.createElement('div');
    overlay.className = OVERLAY_CLASS;
    overlay.addEventListener('click', closeModal);

    const modal = document.createElement('div');
    modal.className = `${MODAL_CLASS} lrg-modal--loading`;

    modal.innerHTML = `
      <div class="lrg-loading-content">
        <div class="lrg-spinner"></div>
        <p class="lrg-loading-text">Crafting smart replies...</p>
        <p class="lrg-loading-subtext">Analyzing message context and generating intelligent responses...</p>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.appendChild(modal);
    activeModal = { modal, overlay };

    requestAnimationFrame(() => {
      positionModal(modal, anchorBtn);
      modal.classList.add('lrg-modal--visible');
      overlay.classList.add('lrg-overlay--visible');
    });
  }

  // =====================================================
  // 9. INJECT COMMENT INTO LINKEDIN
  // =====================================================
  function injectComment(postElement, commentText) {
    // Step 1: Click LinkedIn's native Comment button to open the comment box
    const commentBtn = findCommentButton(postElement);
    if (commentBtn) {
      commentBtn.click();
    }

    // Step 2: Wait for the comment editor to appear, then fill it
    // Try multiple times in case the editor takes time to render
    let attempts = 0;
    const maxAttempts = 5;

    function tryInject() {
      attempts++;
      const editor = findCommentEditor(postElement);
      if (editor) {
        editor.focus();
        editor.innerHTML = '';

        // Create a paragraph element with the comment text
        const p = document.createElement('p');
        p.textContent = commentText;
        editor.appendChild(p);

        // Dispatch events so LinkedIn's framework detects the change
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        editor.dispatchEvent(new Event('change', { bubbles: true }));
        editor.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }));
        editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));

        showToast('Reply inserted! Review it and click Post when ready.');
      } else if (attempts < maxAttempts) {
        setTimeout(tryInject, 500);
      } else {
        // Fallback: copy to clipboard
        navigator.clipboard.writeText(commentText).then(() => {
          showToast('Comment copied to clipboard! Click Comment and paste it.');
        }).catch(() => {
          showToast('Could not auto-insert. Copy this: ' + commentText);
        });
      }
    }

    setTimeout(tryInject, 600);
  }

  function findCommentButton(postElement) {
    const buttons = postElement.querySelectorAll('button');
    for (const btn of buttons) {
      const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
      const text = (btn.textContent || '').trim().toLowerCase();
      // Match "Comment" button but not "X Comments" count
      if (
        ariaLabel.includes('comment') && !ariaLabel.includes('comments') ||
        text === 'comment' ||
        (text.includes('comment') && !text.match(/\d/) && text.length < 20)
      ) {
        return btn;
      }
    }
    return null;
  }

  function findCommentEditor(postElement) {
    // Check within the post element and nearby containers
    const selectors = [
      '[contenteditable="true"].ql-editor',
      '[contenteditable="true"][role="textbox"]',
      '.ql-editor[contenteditable="true"]',
      '[contenteditable="true"][aria-label*="comment"]',
      '[contenteditable="true"][aria-label*="Add a comment"]',
      '[contenteditable="true"][placeholder*="comment"]',
      '[contenteditable="true"]'
    ];

    // Check within the post
    for (const sel of selectors) {
      const editor = postElement.querySelector(sel);
      if (editor) return editor;
    }

    // Check parent container (comment form is often a sibling)
    const parent = postElement.parentElement;
    if (parent) {
      for (const sel of selectors) {
        const editor = parent.querySelector(sel);
        if (editor) return editor;
      }
    }

    // Check grandparent
    const grandparent = parent?.parentElement;
    if (grandparent) {
      for (const sel of selectors.slice(0, 3)) {
        const editor = grandparent.querySelector(sel);
        if (editor) return editor;
      }
    }

    // Proximity search: find the closest editor below the post
    const allEditors = document.querySelectorAll(
      '[contenteditable="true"].ql-editor, [contenteditable="true"][role="textbox"]'
    );
    const postRect = postElement.getBoundingClientRect();
    let closestEditor = null;
    let closestDist = Infinity;

    allEditors.forEach(ed => {
      const edRect = ed.getBoundingClientRect();
      const dist = Math.abs(edRect.top - postRect.bottom);
      if (dist < closestDist && dist < 500 && edRect.top > postRect.top) {
        closestDist = dist;
        closestEditor = ed;
      }
    });

    return closestEditor;
  }

  // =====================================================
  // 10. TOAST NOTIFICATION
  // =====================================================
  function showToast(message) {
    const existing = document.querySelector('.lrg-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'lrg-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('lrg-toast--visible');
    });

    setTimeout(() => {
      toast.classList.remove('lrg-toast--visible');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // =====================================================
  // 11. CLOSE MODAL
  // =====================================================
  function closeModal() {
    if (activeModal) {
      const { modal, overlay } = activeModal;
      activeModal = null; // Null out immediately to prevent race conditions
      modal.classList.remove('lrg-modal--visible');
      overlay.classList.remove('lrg-overlay--visible');
      setTimeout(() => {
        modal?.remove();
        overlay?.remove();
      }, 200);
    }

    // Safety cleanup: remove any orphaned overlays/modals that got stuck
    document.querySelectorAll(`.${OVERLAY_CLASS}, .${MODAL_CLASS}`).forEach(el => {
      if (!activeModal || (el !== activeModal.modal && el !== activeModal.overlay)) {
        el.classList.remove('lrg-modal--visible', 'lrg-overlay--visible');
        setTimeout(() => el.remove(), 200);
      }
    });
  }

  // =====================================================
  // KEYBOARD SHORTCUTS
  // =====================================================
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeModal) {
      closeModal();
    }
  });

  // =====================================================
  // INIT — with extended delay for LinkedIn's SPA to load
  // =====================================================
  function startExtension() {
    log('WhatsApp Bot loaded on:', window.location.href);

    // WhatsApp Web is an SPA — the chat interface may not exist yet
    // Try immediately, then retry a few times
    let retries = 0;
    const maxRetries = 10;

    function tryInit() {
      retries++;
      // Check if we're on a page that has WhatsApp chat interface
      const hasFeed = document.querySelector('main') || document.querySelector('[role="main"]');
      if (hasFeed) {
        log(`Chat interface found on attempt ${retries}. Starting.`);
        init();
      } else if (retries < maxRetries) {
        log(`No chat interface yet (attempt ${retries}/${maxRetries}). Retrying...`);
        setTimeout(tryInit, 1500);
      } else {
        log('Starting anyway after max retries.');
        init();
      }
    }

    // Start after a short delay to let WhatsApp Web's initial render complete
    setTimeout(tryInit, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startExtension);
  } else {
    startExtension();
  }
})();

/* Updated: 2026-12-02 18:40:59 */
/* Updated: 2026-12-02 18:41:02 */
/* Updated: 2026-12-02 18:41:04 */
/* Updated: 2026-12-02 18:41:05 */
/* Updated: 2026-12-02 18:41:08 */
/* Updated: 2026-12-02 18:41:08 */
/* Updated: 2026-12-02 18:41:10 */
/* Updated: 2026-12-02 18:41:14 */
/* Updated: 2026-12-02 18:41:15 */
/* Updated: 2026-12-02 18:41:16 */
/* Updated: 2026-12-02 18:41:19 */
/* Updated: 2026-12-02 18:41:24 */
/* Updated: 2026-12-02 18:41:25 */
/* Updated: 2026-12-02 18:41:25 */
/* Updated: 2026-12-02 18:41:27 */
/* Updated: 2026-12-02 18:41:27 */
/* Updated: 2026-12-02 18:57:37 */
/* Updated: 2026-12-02 18:57:38 */
/* Updated: 2026-12-02 18:57:38 */
/* Updated: 2026-12-02 18:57:41 */
/* Updated: 2026-12-02 18:57:44 */
/* Updated: 2026-12-02 18:57:45 */
/* Updated: 2026-12-02 18:57:46 */
/* Updated: 2026-12-02 18:57:48 */
/* Updated: 2026-12-02 18:57:50 */
/* Updated: 2026-12-02 18:57:58 */
/* Updated: 2026-12-02 18:57:59 */
/* Updated: 2026-12-02 18:58:02 */
/* Updated: 2026-12-02 18:58:03 */
/* Updated: 2026-12-02 18:58:08 */
/* Updated: 2026-12-02 18:58:08 */
/* Updated: 2026-12-02 18:58:09 */
/* Updated: 2026-12-02 18:58:14 */
/* Updated: 2026-12-02 18:58:14 */
/* Updated: 2026-12-02 18:58:17 */
/* Updated: 2026-12-02 18:58:17 */
/* Updated: 2026-12-02 18:58:18 */
/* Updated: 2026-12-02 18:58:21 */
/* Updated: 2026-12-02 18:58:21 */
/* Updated: 2026-12-02 18:58:23 */