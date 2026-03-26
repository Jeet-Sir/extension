

// Wrap in IIFE to avoid global scope pollution and prevent re-declaration errors
(function () {
  // Prevent multiple executions
  if (window.formAnalyzerExecuted) {
    return;
  }
  window.formAnalyzerExecuted = true;

  // Notify extension when website logs out so extension logs out immediately too.
  try {
    const isSabapplier =
      /^(https?:\/\/(www\.)?sabapplier\.com|https?:\/\/[^/]*\.sabapplier\.com|http:\/\/localhost:3000)/.test(window.location.origin) ||
      /^https:\/\/[^/]*-3000\.app\.github\.dev$/.test(window.location.origin);
    if (isSabapplier && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      const EXTENSION_LOGIN_KEY = 'sabapplier_extension_login';
      const EXTENSION_LOGOUT_KEY = 'sabapplier_extension_logout';
      const EXTENSION_LOGOUT_TS_KEY = 'sabapplier_extension_logout_timestamp';
      let lastProcessedLoginTs = null;
      let lastProcessedLogoutTs = null;

      const syncExtensionAuth = function () {
        chrome.runtime.sendMessage({ action: 'SYNC_AUTH_FROM_WEBSITE' }).catch(function () { });
      };

      const clearExtensionAuth = function () {
        chrome.runtime.sendMessage({ action: 'CLEAR_EXTENSION_AUTH' }).catch(function () { });
      };

      const consumeLoginFlag = function () {
        try {
          const loginTs = window.localStorage.getItem(EXTENSION_LOGIN_KEY);

          if (!loginTs) {
            return;
          }

          if (loginTs === lastProcessedLoginTs) {
            return;
          }

          lastProcessedLoginTs = loginTs;
          syncExtensionAuth();
          window.localStorage.removeItem(EXTENSION_LOGIN_KEY);
        } catch (error) { }
      };

      const consumeLogoutFlag = function () {
        try {
          const logoutFlag = window.localStorage.getItem(EXTENSION_LOGOUT_KEY);
          const logoutTs = window.localStorage.getItem(EXTENSION_LOGOUT_TS_KEY);

          if (logoutFlag !== 'true') {
            return;
          }

          if (logoutTs && logoutTs === lastProcessedLogoutTs) {
            return;
          }

          lastProcessedLogoutTs = logoutTs || String(Date.now());
          clearExtensionAuth();

          window.localStorage.removeItem(EXTENSION_LOGOUT_KEY);
          window.localStorage.removeItem(EXTENSION_LOGOUT_TS_KEY);
        } catch (error) { }
      };

      window.addEventListener('sabapplier-website-login', function () {
        consumeLoginFlag();
      });

      window.addEventListener('sabapplier-website-logout', function () {
        clearExtensionAuth();
      });

      window.addEventListener('storage', function (event) {
        if (event.key === EXTENSION_LOGIN_KEY) {
          consumeLoginFlag();
        }
        if (event.key === EXTENSION_LOGOUT_KEY || event.key === EXTENSION_LOGOUT_TS_KEY) {
          consumeLogoutFlag();
        }
      });

      consumeLogoutFlag();
      window.setInterval(function () {
        consumeLogoutFlag();
      }, 1000);
    }
  } catch (e) { }

  // ============ UTILITY FUNCTIONS ============

  // Generate a unique CSS selector for an element
  function getSelector(element) {
    if (!element) return '';

    if (element.id) {
      return `#${element.id}`;
    }

    // Build a path from the element to a unique ancestor
    const path = [];
    let current = element;

    while (current && current !== document.body) {
      let selector = current.tagName.toLowerCase();

      if (current.id) {
        // Ignore known duplicate IDs found commonly in Airtable and other forms
        const ignoreIds = ['pageCellLabelPair'];
        if (!ignoreIds.includes(current.id) && !/^\d/.test(current.id)) { // also ignore IDs starting with numbers which are invalid in some contexts
          selector = `#${CSS.escape(current.id)}`;
          path.unshift(selector);
          break;
        }
      }

      // Add nth-of-type for specificity
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(
          child => child.tagName === current.tagName
        );
        if (siblings.length > 1) {
          const index = siblings.indexOf(current) + 1;
          selector += `:nth-of-type(${index})`;
        }
      }

      path.unshift(selector);
      current = current.parentElement;
    }

    return path.join(' > ');
  }

  // Check if element is visible
  function isVisible(element) {
    if (!element) return false;

    // Google Forms: relaxed check – only return false when clearly hidden.
    // getBoundingClientRect/offsetParent can be wrong after crash or during layout.
    const isGF = location.hostname.includes('docs.google.com');
    if (isGF) {
      try {
        if (!element.isConnected) return false;
        const style = window.getComputedStyle(element);
        // Only disqualify if explicitly hidden on this element; otherwise allow
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return true;
      } catch (e) {
        return true; // On error, don't block (relaxed for GF)
      }
    }

    const style = window.getComputedStyle(element);
    return style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      element.offsetParent !== null;
  }

  function hasHiddenAncestor(element) {
    if (!element) return false;

    // For Google Forms, only check aria-hidden (not generic hidden)
    const isGF = location.hostname.includes('docs.google.com');
    if (isGF) {
      // Only check immediate parent listitem for aria-hidden
      const listItem = element.closest('[role="listitem"]');
      if (listItem && listItem.getAttribute('aria-hidden') === 'true') {
        return true;
      }
      return false;
    }

    return !!element.closest('[aria-hidden="true"], [hidden]');
  }

  function blurIfHiddenFocus() {
    const active = document.activeElement;
    if (active && (hasHiddenAncestor(active) || !isVisible(active))) {
      try {
        active.blur();
      } catch (e) { }
    }
  }

  function safeGoogleFormsClick(element) {
    try {
      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const mouseDown = new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: centerX,
        clientY: centerY,
        button: 0,  // Add this line
        buttons: 1  // Add this line
      });

      const mouseUp = new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: centerX,
        clientY: centerY,
        button: 0,  // Add this line
        buttons: 1  // Add this line
      });

      const click = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: centerX,
        clientY: centerY,
        button: 0,  // Add this line
        buttons: 1  // Add this line
      });

      element.dispatchEvent(mouseDown);
      element.focus();
      element.dispatchEvent(mouseUp);
      element.dispatchEvent(click);
    } catch (e) {
      console.warn('safeGoogleFormsClick failed:', e);
      element.click();
    }
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function isNotionHost() {
    return location.hostname.includes('notion.site') || location.hostname.includes('notion.so');
  }


  function isTypeformLikePage() {
    if (location.hostname.includes('typeform.com')) return true;
    return !!document.querySelector(
      '[data-tf-widget], [data-tf-live], [data-tf-popup], [data-qa="question-wrapper"], [data-qa="question"], [data-testid="question-container"], [data-qa*="choice"]'
    );
  }

  function normalizeTypeformOptionText(input) {
    return String(input || '')
      .toLowerCase()
      .replace(/[\u2018\u2019']/g, '')
      .replace(/[^a-z0-9\s\u0900-\u097f]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripTypeformChoicePrefix(input) {
    return String(input || '').replace(/^[a-z]\s+/, '').trim();
  }

  function expandTypeformValueCandidates(value) {
    const baseRaw = String(value || '').trim();
    const base = normalizeTypeformOptionText(baseRaw);
    if (!base) return [];

    const candidates = new Set([base, normalizeTypeformOptionText(stripTypeformChoicePrefix(baseRaw))]);
    const collapsed = base.replace(/\s+/g, '');
    if (collapsed) candidates.add(collapsed);

    const synonyms = {
      male: ['m', 'man', 'boy'],
      female: ['f', 'woman', 'girl'],
      others: ['other', 'non binary', 'nonbinary'],
      single: ['unmarried'],
      married: ['marriage'],
      divorced: ['divorcee'],
      widowed: ['widow'],
      separated: ['separate'],
      yes: ['y', 'true'],
      no: ['n', 'false'],
      'uttar pradesh': ['up', 'u p', 'u.p.', 'uttarpradesh']
    };

    for (const [key, values] of Object.entries(synonyms)) {
      const normalizedKey = normalizeTypeformOptionText(key);
      if (base === normalizedKey || values.some(v => normalizeTypeformOptionText(v) === base)) {
        candidates.add(normalizedKey);
        values.forEach(v => candidates.add(normalizeTypeformOptionText(v)));
      }
    }

    return Array.from(candidates).filter(Boolean);
  }

  function matchesTypeformOption(optionText, targetValue) {
    const optionNormalizedRaw = normalizeTypeformOptionText(optionText);
    const optionNormalized = normalizeTypeformOptionText(stripTypeformChoicePrefix(optionNormalizedRaw));
    if (!optionNormalized) return false;

    const candidates = expandTypeformValueCandidates(targetValue);
    if (!candidates.length) return false;

    return candidates.some(candidate =>
      candidate && (
        optionNormalized === candidate ||
        optionNormalized.includes(candidate) ||
        candidate.includes(optionNormalized)
      )
    );
  }


  async function fillGoogleFormsDropdown(element, field) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

    try {
      const value = normalize(field.suggested_value);
      console.log('[GF Dropdown] Looking for:', value);

      /* ------------------------------------
         STEP 1: Find the REAL dropdown opener
      ------------------------------------- */
      const opener =
        element.querySelector('[role="option"][aria-selected="true"]') ||
        element.querySelector('.vRMGwf') ||
        element.querySelector('[role="listbox"]') ||
        element;

      if (!opener) {
        console.warn('[GF Dropdown] Dropdown opener not found');
        return { success: false, error: 'Dropdown opener not found' };
      }

      opener.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await sleep(200);
      safeGoogleFormsClick(opener);
      await sleep(800); // overlay render time

      /* ------------------------------------
         STEP 2: Get options from DOCUMENT
         (NOT from listbox)
      ------------------------------------- */
      let options = Array.from(
        document.querySelectorAll('[role="option"]')
      ).filter(o => {
        const text = normalize(o.textContent || '');
        return (
          isVisible(o) &&
          text &&
          text !== 'choose' &&
          text !== 'select'
        );
      });

      if (!options.length) {
        console.warn('[GF Dropdown] No options visible');
        return { success: false, error: 'No options found' };
      }

      /* ------------------------------------
         STEP 3: Match option (flexible)
      ------------------------------------- */
      const matchedOption = options.find(o => {
        const txt = normalize(o.textContent || '');
        const dv = normalize(o.getAttribute('data-value') || '');
        return (
          txt === value ||
          dv === value ||
          txt.includes(value) ||
          dv.includes(value) ||
          value.includes(txt)
        );
      });

      if (!matchedOption) {
        console.warn(
          '[GF Dropdown] Option not matched:',
          value,
          'Available:',
          options.map(o => o.textContent.trim())
        );
        return { success: false, error: 'Option not matched' };
      }

      /* ------------------------------------
         STEP 4: Click the REAL clickable node
      ------------------------------------- */
      const clickTarget =
        matchedOption.querySelector('.vRMGwf') || matchedOption;

      safeGoogleFormsClick(clickTarget);
      await sleep(300);

      /* ------------------------------------
         STEP 5: Verify selection (soft check)
      ------------------------------------- */
      const parentText = normalize(
        element.closest('[role="listbox"]')?.textContent || ''
      );

      if (parentText.includes(value)) {
        console.log('[GF Dropdown] Dropdown filled successfully!');
        return { success: true };
      }

      console.log('[GF Dropdown] Selection assumed successful');
      return { success: true };

    } catch (err) {
      console.error('[GF Dropdown] Fatal error:', err);
      return { success: false, error: err.message };
    }
  }


  function normalizeGoogleFormsLabel(text) {
    return cleanLabel(String(text || '')).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function normalizeGoogleFormsChoice(text) {
    return cleanLabel(String(text || ''))
      .toLowerCase()
      .replace(/\s+/g, ' ')
      // remove leading option prefix like "A ", "1) ", "(B) "
      .replace(/^\s*[\(\[]?[a-z0-9]{1,3}[\)\].:-]?\s+/, '')
      .trim();
  }

  function matchesGoogleFormsChoice(optionText, targetValue) {
    const option = normalizeGoogleFormsChoice(optionText);
    const target = normalizeGoogleFormsChoice(targetValue);
    if (!option || !target) return false;
    if (option === target) return true;
    if (option.endsWith('s') && option.slice(0, -1) === target) return true;
    if (target.endsWith('s') && target.slice(0, -1) === option) return true;
    const isShort = Math.min(option.length, target.length) <= 3;
    if (!isShort && (option.includes(target) || target.includes(option))) return true;
    return false;
  }

  function matchesGoogleFormsLabel(containerLabel, searchLabel) {
    const c = normalizeGoogleFormsLabel(containerLabel);
    const s = normalizeGoogleFormsLabel(searchLabel);
    if (!c || !s) return false;
    if (c === s) return true;

    const cWords = c.split(' ').filter(Boolean);
    const sWords = s.split(' ').filter(Boolean);
    const shortC = c.length <= 5 || cWords.length === 1;
    const shortS = s.length <= 5 || sWords.length === 1;

    // Word-boundary check: if search label is a single word (e.g. "email"),
    // only match containers where it appears as a whole word, not as part of
    // a hyphenated compound like "email-id". Split on spaces AND hyphens.
    const cTokens = c.split(/[\s\-]+/).filter(Boolean);
    const sTokens = s.split(/[\s\-]+/).filter(Boolean);

    if (c.includes(s)) {
      // Avoid short generic labels matching longer labels (e.g., "Name" vs "Company Name")
      if (shortS && c.length > s.length + 2) {
        // Exception: allow if every token in s appears as a standalone token in c
        // AND c doesn't have extra tokens that make it a different compound word.
        // e.g. s="email" → sTokens=["email"], c="email-id" → cTokens=["email","id"]
        // cTokens.length > sTokens.length means c has more parts → reject
        if (cTokens.length > sTokens.length) return false;
        return false;
      }
      return true;
    }

    if (s.includes(c)) {
      // Avoid longer labels matching short generic labels
      if (shortC && s.length > c.length + 2) return false;
      return true;
    }

    return false;
  }

  function findGoogleFormsElementByLabel(label, usedContainers) {
    // Include all Google Forms question container selectors (newer layouts use .geS5n, .lrKTG etc.)
    // Also include Google Forms built-in email-collection view containers
    const containers = document.querySelectorAll(
      '[role="listitem"], .Qr7Oae, .freebirdFormviewerComponentsQuestionBaseRoot, .geS5n, .m2, .lrKTG, ' +
      '.freebirdFormviewerViewItemsEmailItemView, .freebirdFormviewerViewItemsItemItemView'
    );
    const searchLabel = label.toLowerCase().trim();

    console.log('[GF Find] Searching for label:', searchLabel, 'in', containers.length, 'containers');

    for (const container of containers) {
      if (!isVisible(container) || hasHiddenAncestor(container)) continue;

      // Skip containers already used for a previous field (handles duplicate labels like two "Email" fields)
      if (usedContainers && usedContainers.has(container)) {
        console.log('[GF Find] Skipping already-used container for label:', searchLabel);
        continue;
      }

      const headingEl = container.querySelector('[role="heading"], .M7eMe, .freebirdFormviewerComponentsQuestionBaseTitle');
      const containerLabel = headingEl ? cleanLabel(headingEl.textContent).toLowerCase() : '';

      if (matchesGoogleFormsLabel(containerLabel, searchLabel)) {
        console.log('[GF Find] Found matching container for:', containerLabel);

        // Mark this container as used so duplicate-label fields get the NEXT matching container
        if (usedContainers) usedContainers.add(container);

        // Priority order for Google Forms elements
        // IMPORTANT: Dropdown/Listbox FIRST to avoid text injection into dropdown display area

        // 1. Dropdown/Listbox (highest priority - must use click simulation)
        const dropdown = container.querySelector('[role="listbox"]');
        if (dropdown) {
          console.log('[GF Find] Found dropdown (listbox) - will use click simulation');
          return dropdown;
        }

        // 2. Date input (Google Forms Date of Birth - input type="date")
        const dateInput = container.querySelector('input[type="date"]');
        if (dateInput) {
          console.log('[GF Find] Found date input');
          return dateInput;
        }

        // 3. Standard input fields (only if no dropdown)
        const textInput = container.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"]');
        if (textInput) {
          console.log('[GF Find] Found text input');
          return textInput;
        }

        // 4. Textarea
        const textArea = container.querySelector('textarea');
        if (textArea) {
          console.log('[GF Find] Found textarea');
          return textArea;
        }

        // 5. Checkboxes - return container
        const hasCheckboxes = container.querySelector('[role="checkbox"]');
        if (hasCheckboxes) {
          console.log('[GF Find] Found checkbox group');
          return container;
        }

        // 6. Radio buttons - return container
        const hasRadios = container.querySelector('[role="radio"], [role="radiogroup"]');
        if (hasRadios) {
          console.log('[GF Find] Found radio group');
          return container;
        }

        console.log('[GF Find] Returning container as fallback');
        return container;
      }
    }

    // Special fallback: Google Forms built-in email collection field (enabled via form settings)
    // has input[type="email"] which may be outside standard listitem containers.
    // Only use this fallback when the search label is clearly an "email" variant.
    const emailVariants = ['email', 'e-mail', 'email address', 'your email', 'mail'];
    const isEmailSearch = emailVariants.some(v => searchLabel === v || searchLabel.startsWith(v + ' ') || searchLabel.endsWith(' ' + v));
    if (isEmailSearch) {
      const allEmailInputs = Array.from(document.querySelectorAll('input[type="email"]'))
        .filter(inp => isVisible(inp) && !hasHiddenAncestor(inp) && !(usedContainers && usedContainers.has(inp)));
      if (allEmailInputs.length > 0) {
        console.log('[GF Find] Email fallback: found input[type="email"]', allEmailInputs[0]);
        if (usedContainers) usedContainers.add(allEmailInputs[0]);
        return allEmailInputs[0];
      }
    }

    console.log('[GF Find] No matching container found');
    return null;
  }

  async function fillGoogleFormsTextField(element, value) {
    console.log('[GF Text] Filling text field with:', value);

    try {
      element.scrollIntoView({ block: 'center', behavior: 'instant' });
      await sleep(100);

      // पहले क्लिक करें ताकि Google को पता चले यूजर आया है
      element.click();
      element.focus();
      await sleep(100);

      // वैल्यू सेट करें
      element.value = value;

      // Events का सही क्रम (Sequence) बहुत जरूरी है
      element.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(50);
      element.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(50);
      element.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));

      element.blur(); // फोकस हटाएं
      await sleep(200); // सेव होने का इंतज़ार करें

      return { success: true };
    } catch (e) {
      console.error('[GF Text] Error:', e);
      return { success: false, error: e.message };
    }
  }

  // --- NEW FUNCTION FOR GOOGLE FORMS DATE ---
  async function fillGoogleFormsDate(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    try {
      // ---- Parse date ----
      let day, month, year;
      const str = String(value).trim();

      let m;
      if ((m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/))) {
        [_, day, month, year] = m;
      } else if ((m = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/))) {
        [_, year, month, day] = m;
      } else {
        const d = new Date(str);
        if (!isNaN(d)) {
          day = d.getDate();
          month = d.getMonth() + 1;
          year = d.getFullYear();
        }
      }

      if (!day || !month || !year) {
        return { success: false, error: 'Invalid DOB format' };
      }

      day = String(day).padStart(2, '0');
      month = String(month).padStart(2, '0');
      year = String(year);

      // ---- Find actual GF date inputs ----
      const inputs = container.querySelectorAll(
        'input[type="text"]:not([aria-hidden="true"])'
      );

      if (inputs.length < 3) {
        return { success: false, error: 'Date inputs not found' };
      }

      const map = { day, month, year };

      for (const input of inputs) {
        const label =
          (input.getAttribute('aria-label') || input.placeholder || '').toLowerCase();

        let val = '';
        if (label.includes('day')) val = map.day;
        else if (label.includes('month')) val = map.month;
        else if (label.includes('year')) val = map.year;

        if (!val) continue;

        input.scrollIntoView({ block: 'center' });
        input.focus();
        await sleep(80);

        input.value = val;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
        await sleep(50);

        input.blur();
        await sleep(80);
      }

      return { success: true };

    } catch (e) {
      console.error('[GF DOB] Error:', e);
      return { success: false, error: e.message };
    }
  }



  async function fillGoogleFormsCheckbox(container, value) {
    console.log('[GF Checkbox] Filling checkbox with:', value);

    try {
      // 1. Normalize the search value (remove extra spaces)
      const normalize = (str) => String(str).toLowerCase().replace(/\s+/g, ' ').trim();
      const searchValue = normalize(value);

      const checkboxes = container.querySelectorAll('[role="checkbox"]');
      console.log('[GF Checkbox] Found', checkboxes.length, 'checkboxes');

      for (const checkbox of checkboxes) {
        // Get all possible attributes
        const ariaLabel = checkbox.getAttribute('aria-label') || '';
        const dataValue = checkbox.getAttribute('data-answer-value') || '';
        const textContent = checkbox.textContent || '';

        // Normalize DOM values
        const nAria = normalize(ariaLabel);
        const nData = normalize(dataValue);
        const nText = normalize(textContent);

        console.log(`[GF Checkbox] Comparing: "${nData}" vs "${searchValue}"`);

        // Robust comparison
        if (nData === searchValue || nAria === searchValue || nText === searchValue ||
          nText.includes(searchValue) || nData.includes(searchValue)) {

          // Check if already checked to avoid unchecking
          const isChecked = checkbox.getAttribute('aria-checked') === 'true';
          if (isChecked) {
            console.log('[GF Checkbox] Already checked, skipping.');
            return { success: true };
          }

          // Find the clickable container (Google Forms structure)
          const clickTarget = checkbox.closest('.docssharedWizToggleLabeledContainer') || checkbox;

          // Scroll and Wait
          clickTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
          await sleep(100);

          // USE SAFE CLICK (Very Important for Google Forms)
          safeGoogleFormsClick(clickTarget);
          await sleep(200); // Wait for animation

          return { success: true };
        }
      }

      console.log('[GF Checkbox] No matching checkbox found');
      return { success: false, error: 'No matching checkbox' };
    } catch (e) {
      console.error('[GF Checkbox] Error:', e);
      return { success: false, error: e.message };
    }
  }

  async function fillGoogleFormsRadio(container, value) {
    console.log('[GF Radio] Filling radio with:', value);

    try {
      const searchValue = String(value || '').trim();
      const radios = container.querySelectorAll('[role="radio"]');

      console.log('[GF Radio] Found', radios.length, 'radios');

      for (const radio of radios) {
        const radioLabel = radio.getAttribute('aria-label') || radio.getAttribute('data-value') || '';
        const radioText = radio.textContent || '';
        const containerText =
          radio.closest('.docssharedWizToggleLabeledContainer')?.innerText ||
          radio.closest('.docssharedWizToggleLabeledContent')?.innerText ||
          '';

        const candidates = [radioLabel, radioText, containerText].filter(Boolean);
        console.log('[GF Radio] Checking:', candidates, 'vs', searchValue);

        const matched = candidates.some(text => matchesGoogleFormsChoice(text, searchValue));

        if (matched) {
          const clickTarget = radio.closest('.docssharedWizToggleLabeledContainer') || radio;
          console.log('[GF Radio] Clicking:', clickTarget);

          clickTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
          await sleep(50);
          clickTarget.click();
          await sleep(100);

          return { success: true };
        }
      }

      console.log('[GF Radio] No matching radio found');
      return { success: false, error: 'No matching radio' };
    } catch (e) {
      console.error('[GF Radio] Error:', e);
      return { success: false, error: e.message };
    }
  }


  // --- SPECIAL FUNCTION FOR NOTION CHECKBOX / RADIO ---
  async function fillNotionCheckboxOrRadio(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const targets = String(value || '')
      .split(',')
      .map(v => normalize(v))
      .filter(Boolean);

    try {
      if (!container) container = document.body;
      if (!targets.length) return { success: false, error: 'Empty target value' };

      const getChoiceNodes = () => Array.from(
        container.querySelectorAll('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"], label')
      );

      let options = [];
      for (let attempt = 0; attempt < 5; attempt++) {
        options = getChoiceNodes();
        if (options.length > 0) break;
        await sleep(120);
      }
      if (!options.length) {
        return { success: false, error: 'No notion choices found' };
      }

      const findSingleChoiceRow = (node) => {
        let current = node && node.parentElement ? node.parentElement : null;
        while (current && current !== container) {
          const count = current.querySelectorAll('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"]').length;
          if (count <= 1) return current;
          current = current.parentElement;
        }
        return null;
      };

      const getCheckedState = (control) => {
        if (!control) return false;
        if (control.matches && control.matches('input[type="checkbox"], input[type="radio"]')) return !!control.checked;
        if (control.getAttribute && control.getAttribute('aria-checked') != null) return control.getAttribute('aria-checked') === 'true';
        const inner = control.querySelector && control.querySelector('input[type="checkbox"], input[type="radio"]');
        if (inner) return !!inner.checked;
        return false;
      };

      let matched = false;

      for (const node of options) {
        let option = node;
        let clickTarget = node;

        if (node.tagName && node.tagName.toLowerCase() === 'label') {
          const controlInLabel = node.querySelector('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"]');
          if (!controlInLabel) continue;
          option = controlInLabel;
          clickTarget = node;
        } else if (node.matches && node.matches('input[type="checkbox"], input[type="radio"]')) {
          const labelledById = node.id && typeof CSS !== 'undefined' && CSS.escape
            ? container.querySelector(`label[for="${CSS.escape(node.id)}"]`)
            : null;
          clickTarget = node.closest('label') || labelledById || findSingleChoiceRow(node) || node;
        } else if (node.matches && node.matches('[role="checkbox"], [role="radio"]')) {
          clickTarget = findSingleChoiceRow(node) || node.closest('label') || node;
        }

        const optionRole = (option.getAttribute && option.getAttribute('role')) || '';
        const optionType = (option.type || '').toLowerCase();
        const isRadio = optionType === 'radio' || optionRole === 'radio';
        const optionValue = normalize(
          option.getAttribute('aria-label') ||
          option.getAttribute('data-value') ||
          option.getAttribute('value') ||
          option.value ||
          ''
        );

        const optionText = normalize(
          (clickTarget && clickTarget.textContent) ||
          option.textContent ||
          optionValue
        );

        const isMatch = targets.some(t =>
          (optionText && (optionText === t || optionText.includes(t) || t.includes(optionText))) ||
          (optionValue && (optionValue === t || optionValue.includes(t) || t.includes(optionValue)))
        );

        if (!isMatch) continue;

        const alreadyChecked = getCheckedState(option);

        matched = true;
        if (alreadyChecked) {
          if (isRadio) return { success: true };
          continue;
        }

        if (clickTarget.scrollIntoView) {
          clickTarget.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        await sleep(90);

        clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        clickTarget.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        clickTarget.click();

        option.dispatchEvent(new Event('input', { bubbles: true }));
        option.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(80);

        if (!getCheckedState(option) && option.click) {
          option.click();
          option.dispatchEvent(new Event('change', { bubbles: true }));
        }

        console.log('[Notion Fill] Selected option:', optionText || optionValue, 'Checked:', getCheckedState(option));
        await sleep(40);

        if (isRadio) return { success: true };
      }

      return { success: matched };
    } catch (e) {
      console.error('[Notion Choice] Error:', e);
      return { success: false, error: e.message || String(e) };
    }
  }

  // --- SPECIAL FUNCTION FOR NOTION DROPDOWN ---
  async function fillNotionDropdown(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const targets = String(value || '')
      .split(',')
      .map(v => normalize(v))
      .filter(Boolean);

    try {
      if (!container) container = document.body;
      if (!targets.length) return { success: false, error: 'Empty target value' };

      const selectEl = container.querySelector('select');
      if (selectEl) {
        const match = Array.from(selectEl.options || []).find(opt => {
          const text = normalize(opt.textContent || '');
          const val = normalize(opt.value || '');
          return targets.some(t => text === t || text.includes(t) || val === t || val.includes(t));
        });
        if (!match) return { success: false, error: 'No matching select option found' };
        selectEl.value = match.value;
        selectEl.dispatchEvent(new Event('input', { bubbles: true }));
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        return { success: true };
      }

      const trigger =
        container.querySelector('[role="combobox"]') ||
        container.querySelector('[role="button"][aria-haspopup="listbox"]') ||
        container.querySelector('button[aria-haspopup="listbox"]') ||
        container.querySelector('[role="listbox"]');

      if (!trigger) return { success: false, error: 'No Notion dropdown trigger found' };

      trigger.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await sleep(120);
      trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      trigger.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      trigger.click();
      await sleep(220);

      let options = [];
      const controlledId = trigger.getAttribute && trigger.getAttribute('aria-controls');
      if (controlledId) {
        const controlledNode = document.getElementById(controlledId);
        if (controlledNode) {
          options = Array.from(controlledNode.querySelectorAll('[role="option"], li, button'));
        }
      }

      if (!options.length) {
        options = Array.from(
          document.querySelectorAll('[role="option"], [role="listbox"] li, [role="listbox"] button')
        ).filter(opt => isVisible(opt) && !(opt.closest && opt.closest('[aria-hidden="true"]')));
      }

      const match = options.find(opt => {
        const text = normalize(opt.textContent || opt.getAttribute('aria-label') || '');
        const val = normalize(opt.getAttribute('data-value') || opt.getAttribute('value') || '');
        return targets.some(t =>
          (text && (text === t || text.includes(t) || t.includes(text))) ||
          (val && (val === t || val.includes(t) || t.includes(val)))
        );
      });

      if (!match) {
        return {
          success: false,
          error: 'No matching dropdown option found'
        };
      }

      match.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await sleep(80);
      match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      match.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      match.click();

      trigger.dispatchEvent(new Event('input', { bubbles: true }));
      trigger.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(120);
      return { success: true };
    } catch (e) {
      console.error('[Notion Dropdown] Error:', e);
      return { success: false, error: e.message || String(e) };
    }
  }

  // --- SPECIAL FUNCTION FOR NOTION DATE ---
  async function fillNotionDate(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const dateValue = String(value || '').trim();
    const normalizeDate = (raw) => {
      const dmy = raw.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
      if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
      const ymd = raw.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
      if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
      return raw;
    };

    try {
      if (!container) container = document.body;

      const directInput = container.querySelector(
        'input[type="date"], input[type="text"], input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), textarea'
      );
      if (directInput && !directInput.readOnly) {
        directInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
        directInput.focus();
        directInput.value = normalizeDate(dateValue);
        directInput.dispatchEvent(new Event('input', { bubbles: true }));
        directInput.dispatchEvent(new Event('change', { bubbles: true }));
        directInput.blur();
        return { success: true };
      }

      const dateBtn =
        (container && container.querySelector &&
          container.querySelector('[role="button"], [data-testid="property-value"]')) ||
        document.querySelector('[data-testid="property-value"], [role="button"][data-testid*="date"]');
      if (!dateBtn) return { success: false };

      dateBtn.scrollIntoView({ block: 'center' });
      await sleep(100);
      dateBtn.focus();
      dateBtn.click();

      const textSpan = dateBtn.querySelector('div, span');
      if (textSpan) {
        textSpan.textContent = dateValue;
      }

      return { success: true };
    } catch (e) {
      console.error('[Notion Date] Error:', e);
      return { success: false, error: e.message };
    }
  }

  // --- SPECIAL FUNCTION FOR CUSTOM RADIO ---
  async function fillCustomRadio(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s).toLowerCase().trim();

    const targetValue = normalize(value);

    // Step 1: find all radios inside this question
    const radios = container.querySelectorAll('input[type="radio"]');
    if (!radios.length) {
      return { success: false, error: 'No radios found' };
    }

    for (const radio of radios) {
      // Step 2: extract label text (robust)
      let labelText = '';

      // a) next sibling text
      const flexContainer = radio.closest('.flex.items-start') || radio.closest('.flex');
      const textDiv =
        flexContainer?.querySelector('.flex-1') ||
        flexContainer?.querySelector('div:not(:has(input))') ||
        radio.parentElement?.nextElementSibling ||
        radio.closest('div')?.querySelector('div:not(:has(input))');

      if (textDiv) labelText = textDiv.textContent;

      // b) fallback from id
      if (!labelText && radio.id) {
        const parts = radio.id.split('_');
        if (parts.length > 1) {
          labelText = parts.slice(-2, -1)[0] || parts[parts.length - 1];
        }
      }

      const normLabel = normalize(labelText);

      if (
        normLabel === targetValue ||
        normLabel.includes(targetValue) ||
        targetValue.includes(normLabel)
      ) {
        // Step 3: CLICK (real user-like)
        const clickTarget =
          radio.closest('.flex.items-start') ||
          radio.closest('label') ||
          radio;

        clickTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
        await sleep(80);

        // Focus & Native React checked setter
        radio.focus();
        try {
          const nativeInputCheckedSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "checked")?.set;
          if (nativeInputCheckedSetter) {
            nativeInputCheckedSetter.call(radio, true);
          } else {
            radio.checked = true;
          }
        } catch (e) { }

        // dispatch mouse events on container for custom radio logic
        clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        await sleep(20);
        clickTarget.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        clickTarget.click();

        if (clickTarget !== radio) {
          radio.click();
        }

        radio.dispatchEvent(new Event('change', { bubbles: true }));
        radio.dispatchEvent(new Event('input', { bubbles: true }));

        await sleep(120);

        return { success: true };
      }
    }

    return { success: false, error: 'Matching radio not found' };
  }
  // Tally Checkbox Filler
  async function fillTallyCheckbox(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s).toLowerCase().trim();

    const target = normalize(value);

    // find all clickable checkbox rows
    const options = [...container.querySelectorAll('[data-block-type="CHECKBOX"]')]
      .map(b => b.closest('.tally-block'));

    for (const opt of options) {
      const text = normalize(opt.textContent || '');

      if (text.includes(target)) {
        opt.scrollIntoView({ block: 'center' });
        await sleep(80);

        // real click
        opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        opt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        opt.click();

        await sleep(150);
        return { success: true };
      }
    }

    return { success: false, error: 'Checkbox option not found' };
  }
  // Tally Dropdown Filler
  // async function fillTallyDropdown(container, value) {
  //   const sleep = ms => new Promise(r => setTimeout(r, ms));
  //   const normalize = s => String(s).toLowerCase().trim();

  //   const target = normalize(value);

  //   // 1️⃣ find dropdown trigger (button-like div)
  //   const trigger =
  //     container.querySelector('[data-block-type="DROPDOWN"]') ||
  //     container.querySelector('button') ||
  //     container.querySelector('[tabindex="0"]');

  //   if (!trigger) {
  //     return { success: false, error: 'Dropdown trigger not found' };
  //   }

  //   trigger.scrollIntoView({ block: 'center' });
  //   trigger.click();
  //   await sleep(250);

  //   // 2️⃣ visible dropdown options (portal based)
  //   const options = [...document.querySelectorAll('.tally-block')]
  //     .filter(b => b.textContent && b.offsetParent !== null);

  //   for (const opt of options) {
  //     const text = normalize(opt.textContent);

  //     if (text === target || text.includes(target)) {
  //       opt.scrollIntoView({ block: 'center' });
  //       await sleep(60);

  //       opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  //       opt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  //       opt.click();

  //       await sleep(200);
  //       return { success: true };
  //     }
  //   }
  //
  //   return { success: false, error: 'Dropdown option not found' };
  // }

  // async function fillTallyDropdown(container, value) {
  //   const sleep = ms => new Promise(r => setTimeout(r, ms));
  //   const normalize = s => String(s || '').toLowerCase().trim();
  //   const target = normalize(value);

  //   /* ------------------------------------
  //      STEP 1: Find REAL input trigger
  //   ------------------------------------ */
  //   const input =
  //     container.querySelector('input[type="text"]') ||
  //     container.querySelector('input');

  //   if (!input) {
  //     return { success: false, error: 'Dropdown input not found' };
  //   }

  //   input.scrollIntoView({ block: 'center' });
  //   input.focus();
  //   input.click();
  //   await sleep(300);

  //   /* ------------------------------------
  //      STEP 2: Find OPEN context menu (PORTAL)
  //   ------------------------------------ */
  //   const menu = Array.from(
  //     document.querySelectorAll('.tally-context-menu')
  //   ).find(m => m.offsetParent !== null);

  //   if (!menu) {
  //     return { success: false, error: 'Dropdown menu not visible' };
  //   }

  //   /* ------------------------------------
  //      STEP 3: Get list items
  //   ------------------------------------ */
  //   const items = Array.from(
  //     menu.querySelectorAll('.list-item')
  //   ).filter(i => normalize(i.textContent));

  //   if (!items.length) {
  //     return { success: false, error: 'No dropdown options found' };
  //   }

  //   /* ------------------------------------
  //      STEP 4: Match option (Google-style)
  //   ------------------------------------ */
  //   const match = items.find(item => {
  //     const text =
  //       normalize(item.textContent) ||
  //       normalize(item.querySelector('[title]')?.getAttribute('title'));
  //     return (
  //       text === target ||
  //       text.includes(target) ||
  //       target.includes(text)
  //     );
  //   });

  //   if (!match) {
  //     return {
  //       success: false,
  //       error: 'Dropdown option not matched',
  //       available: items.map(i => i.textContent.trim())
  //     };
  //   }

  //   /* ------------------------------------
  //      STEP 5: REAL click (React safe)
  //   ------------------------------------ */
  //   match.scrollIntoView({ block: 'center' });

  //   match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  //   match.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  //   match.click();

  //   await sleep(200);

  //   /* ------------------------------------
  //      STEP 6: Verify selection
  //   ------------------------------------ */
  // }

  // async function fillTypeformDropdown(container, value) {
  //   const sleep = ms => new Promise(r => setTimeout(r, ms));
  //   const normalize = s => String(s || '').toLowerCase().trim();
  //   const target = normalize(value);

  //   const trigger =
  //     container.querySelector('[role="combobox"]') ||
  //     container.querySelector('[role="listbox"]') ||
  //     container.querySelector('select') ||
  //     container.querySelector('button[aria-haspopup="listbox"]') ||
  //     container.querySelector('button');

  //   if (!trigger) {
  //     return { success: false, error: 'Dropdown trigger not found' };
  //   }

  //   trigger.scrollIntoView({ block: 'center' });
  //   trigger.click();
  //   await sleep(250);

  //   let options = Array.from(document.querySelectorAll('[role="option"]'));
  //   if (options.length === 0) {
  //     options = Array.from(container.querySelectorAll('[data-qa*="choice"], button, li'));
  //   }

  //   for (const opt of options) {
  //     if (isTypeformActionButton(opt)) continue;
  //     const text = normalize(opt.getAttribute('aria-label') || opt.textContent || opt.value || '');
  //     if (!text) continue;
  //     if (text === target || text.includes(target) || target.includes(text)) {
  //       opt.scrollIntoView({ block: 'center' });
  //       await sleep(60);
  //       opt.click();
  //       await sleep(120);
  //       return { success: true };
  //     }
  //   }

  //   return { success: false, error: 'Dropdown option not found' };
  // }

  // Typeform helpers
  function isTypeformActionButton(el) {
    if (!el) return false;
    const text = (el.textContent || '').trim().toLowerCase();
    const qa = (el.getAttribute('data-qa') || '').toLowerCase();
    return text === 'next' || text === 'submit' || text === 'done' || qa.includes('submit') || qa.includes('next');
  }

  function getTypeformOptionText(optionEl) {
    if (!optionEl) return '';
    const choiceLabel =
      optionEl.querySelector?.('[data-qa*="ChoiceLabel"]') ||
      optionEl.querySelector?.('[data-qa*="choice-label"]') ||
      optionEl.querySelector?.('[data-qa*="choice"] span') ||
      optionEl.querySelector?.('span');
    if (choiceLabel && choiceLabel.textContent && choiceLabel.textContent.trim()) {
      return cleanLabelKeepNumber(choiceLabel.textContent);
    }
    const direct =
      optionEl.getAttribute('aria-label') ||
      optionEl.getAttribute('data-qa-choice-label') ||
      optionEl.getAttribute('data-qa-label') ||
      optionEl.value ||
      '';
    if (direct && String(direct).trim()) {
      return cleanLabelKeepNumber(direct);
    }
    return cleanLabelKeepNumber(optionEl.textContent || '');
  }

  function matchesTypeformOptionIncludes(optionText, targetValue) {
    const option = normalizeTypeformOptionText(optionText).replace(/\s+/g, '');
    const target = normalizeTypeformOptionText(targetValue).replace(/\s+/g, '');
    if (!option || !target) return false;
    return target.includes(option) || option.includes(target);
  }

  async function fillTypeformChoice(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const target = String(value || '').trim();

    const optionSelectors = [
      '[role="radio"]',
      'input[type="radio"]',
      '[data-qa*="choice"]',
      'button'
    ];
    const options = [];
    optionSelectors.forEach(sel => {
      container.querySelectorAll(sel).forEach(el => options.push(el));
    });

    for (const opt of options) {
      if (isTypeformActionButton(opt)) continue;
      const text = getTypeformOptionText(opt);
      if (!text) continue;
      if (matchesTypeformOption(text, target)) {
        opt.scrollIntoView({ block: 'center' });
        await sleep(60);
        opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        opt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        opt.click();
        await sleep(120);
        return { success: true };
      }
    }
    return { success: false, error: 'Choice not found' };
  }

  async function fillTypeformRadio(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    if (!container || !value) {
      return { success: false, error: 'Container or value missing' };
    }

    // Typeform focused block handling (radio)
    const focusedFieldset = document.querySelector('fieldset[data-qa-focused="true"]');
    if (focusedFieldset) {
      const focusedButtons = Array.from(
        focusedFieldset.querySelectorAll('button[role="radio"], [role="radio"]')
      ).filter(btn => isVisible(btn) && !isTypeformActionButton(btn));

      if (focusedButtons.length) {
        for (const btn of focusedButtons) {
          const text = getTypeformOptionText(btn);
          if (!text) continue;
          if (!matchesTypeformOptionIncludes(text, value)) continue;
          if (btn.getAttribute('aria-checked') !== 'true') {
            btn.scrollIntoView({ block: 'center' });
            await sleep(40);
            btn.click();
            await sleep(120);
          }
          return { success: true };
        }
        return { success: false, error: 'Matching radio option not found' };
      }
    }

    const radios = Array.from(container.querySelectorAll('[role="radio"]'));
    const fallback = Array.from(container.querySelectorAll('[data-qa*="choice"], button')).filter(
      el => !isTypeformActionButton(el)
    );
    const options = radios.length ? radios : fallback;

    if (!options.length) {
      return { success: false, error: 'No radio options found' };
    }

    for (const opt of options) {
      const raw = opt.getAttribute('aria-label') || opt.textContent || '';
      if (!matchesTypeformOption(raw, value)) continue;

      opt.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await sleep(80);
      opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      opt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      opt.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await sleep(150);
      return { success: true };
    }

    return { success: false, error: 'Matching radio option not found' };
  }

  async function fillTypeformCheckbox(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const targets = String(value || '')
      .split(',')
      .map(v => String(v || '').trim())
      .filter(Boolean);

    // Typeform focused block handling (multi-select)
    const focusedFieldset = document.querySelector('fieldset[data-qa-focused="true"]');
    if (focusedFieldset) {
      const focusedButtons = Array.from(
        focusedFieldset.querySelectorAll('button[role="checkbox"]')
      ).filter(btn => isVisible(btn) && !isTypeformActionButton(btn));

      if (focusedButtons.length) {
        let matched = false;
        for (const btn of focusedButtons) {
          const text = getTypeformOptionText(btn);
          if (!text) continue;
          const shouldCheck = targets.some(t => matchesTypeformOptionIncludes(text, t));
          if (!shouldCheck) continue;

          if (btn.getAttribute('aria-checked') !== 'true') {
            btn.scrollIntoView({ block: 'center' });
            await sleep(40);
            btn.click();
            await sleep(120);
          }
          matched = true;
        }
        return { success: matched, error: matched ? null : 'Checkbox option not found' };
      }
    }

    const optionSelectors = [
      '[role="checkbox"]',
      'input[type="checkbox"]',
      '[data-qa*="choice"]',
      'button'
    ];
    const options = [];
    optionSelectors.forEach(sel => {
      container.querySelectorAll(sel).forEach(el => options.push(el));
    });

    let matched = false;
    for (const opt of options) {
      if (isTypeformActionButton(opt)) continue;
      const text = opt.getAttribute('aria-label') || opt.textContent || opt.value || '';
      const shouldCheck = targets.some(t => matchesTypeformOption(text, t));
      if (!shouldCheck) continue;

      opt.scrollIntoView({ block: 'center' });
      await sleep(60);
      opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      opt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      opt.click();
      await sleep(120);
      matched = true;
    }
    return { success: matched, error: matched ? null : 'Checkbox option not found' };
  }

  async function fillTypeformDropdown(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    if (!container || !value) {
      return { success: false, error: 'Container or value missing' };
    }

    const nativeSelect = container.querySelector('select');
    if (nativeSelect) {
      const nativeMatch = Array.from(nativeSelect.options || []).find(opt =>
        matchesTypeformOption(opt.textContent || opt.value || '', value)
      );
      if (!nativeMatch) return { success: false, error: 'Dropdown option not matched' };

      nativeSelect.value = nativeMatch.value;
      nativeSelect.dispatchEvent(new Event('input', { bubbles: true }));
      nativeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      return { success: true };
    }

    const trigger =
      container.querySelector('button[aria-haspopup="dialog"]') ||
      container.querySelector('button[aria-haspopup="listbox"]') ||
      container.querySelector('[role="combobox"]') ||
      container.querySelector('[role="listbox"]');

    if (!trigger) {
      return { success: false, error: 'Dropdown trigger not found' };
    }

    trigger.scrollIntoView({ block: 'center' });
    await sleep(80);
    trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    trigger.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    trigger.click();

    await sleep(450);

    const options = Array.from(
      document.querySelectorAll('[role="option"], [data-qa*="choice"], li, button')
    ).filter(opt => isVisible(opt) && !isTypeformActionButton(opt));

    if (!options.length) {
      return { success: false, error: 'Dropdown options not found' };
    }

    const match = options.find(opt =>
      matchesTypeformOption(opt.getAttribute('aria-label') || opt.innerText || opt.textContent || '', value)
    );

    if (!match) {
      return { success: false, error: 'Dropdown option not matched' };
    }

    match.scrollIntoView({ block: 'center' });
    await sleep(60);
    match.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    match.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    match.click();

    await sleep(200);

    if (matchesTypeformOption(trigger.innerText || trigger.textContent || '', value)) {
      return { success: true };
    }

    return { success: true };
  }

  // Jotform helpers
  async function fillJotformRadio(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s || '').toLowerCase().trim();
    const target = normalize(value);

    const radioItems = Array.from(container.querySelectorAll('.form-radio-item, input[type="radio"], [role="radio"]'));
    for (const item of radioItems) {
      const input = item.matches?.('input[type="radio"]') ? item : item.querySelector?.('input[type="radio"]');
      const labelEl = item.querySelector?.('label') || (input ? container.querySelector(`label[for="${input.id}"]`) : null);
      const text = normalize(labelEl?.textContent || item.getAttribute?.('aria-label') || input?.value || item.textContent || '');
      if (!text) continue;
      if (text === target || text.includes(target) || target.includes(text)) {
        const clickTarget = labelEl || item;
        clickTarget.scrollIntoView({ block: 'center' });
        await sleep(60);
        clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        clickTarget.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        clickTarget.click();
        await sleep(120);
        return { success: true };
      }
    }
    return { success: false, error: 'Radio option not found' };
  }

  // async function fillJotformCheckbox(container, value) {
  //   const sleep = ms => new Promise(r => setTimeout(r, ms));
  //   const normalize = s => String(s || '').toLowerCase().trim();
  //   const targets = String(value || '')
  //     .split(',')
  //     .map(v => normalize(v))
  //     .filter(Boolean);

  //   const checkboxItems = Array.from(container.querySelectorAll('.form-checkbox-item, input[type="checkbox"], [role="checkbox"]'));
  //   let matched = false;
  //   for (const item of checkboxItems) {
  //     const input = item.matches?.('input[type="checkbox"]') ? item : item.querySelector?.('input[type="checkbox"]');
  //     const labelEl = item.querySelector?.('label') || (input ? container.querySelector(`label[for="${input.id}"]`) : null);
  //     const text = normalize(labelEl?.textContent || item.getAttribute?.('aria-label') || input?.value || item.textContent || '');
  //     if (!text) continue;
  //     const shouldCheck = targets.some(t => text === t || text.includes(t) || t.includes(text));
  //     if (shouldCheck) {
  //       const clickTarget = labelEl || item;
  //       clickTarget.scrollIntoView({ block: 'center' });
  //       await sleep(60);
  //       clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  //       clickTarget.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  //       clickTarget.click();
  //       await sleep(120);
  //       matched = true;
  //     }
  //   }
  //   return { success: matched, error: matched ? null : 'Checkbox option not found' };
  // }

  async function fillJotformCheckbox(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s || '').toLowerCase().trim();

    if (!value) return { success: false, error: 'No value provided' };

    const targets = Array.isArray(value)
      ? value.map(v => normalize(v))
      : String(value).split(',').map(v => normalize(v));

    const items = Array.from(
      container.querySelectorAll('.form-checkbox-item')
    );

    let matched = false;

    for (const item of items) {
      const input = item.querySelector('input[type="checkbox"]');
      const label = item.querySelector('label');

      if (!input || !label) continue;

      const text = normalize(label.textContent || input.value || '');

      if (targets.some(t => text === t || text.includes(t) || t.includes(text))) {
        // 🔥 ONLY THIS WORKS IN JOTFORM
        label.scrollIntoView({ block: 'center' });

        label.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        label.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        label.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        await sleep(120);
        matched = true;
      }
    }

    /* =====================================
       🔥 FORCE JOTFORM GROUP VALIDATION
    ===================================== */
    if (matched) {
      container.classList.remove('form-line-error');

      container
        .querySelectorAll('.form-validation-error')
        .forEach(el => el.classList.remove('form-validation-error'));

      container.dispatchEvent(new Event('change', { bubbles: true }));
      container.dispatchEvent(new Event('blur', { bubbles: true }));

      await sleep(150);
      return { success: true };
    }

    return { success: false, error: 'No matching checkbox found' };
  }



  async function fillJotformDropdown(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const normalize = s => String(s || '').toLowerCase().trim();
    const target = normalize(value);

    const selectEl = container.querySelector('select');
    if (selectEl) {
      const options = Array.from(selectEl.options);
      const match = options.find(opt => normalize(opt.value) === target || normalize(opt.text) === target || normalize(opt.text).includes(target));
      if (match) {
        selectEl.value = match.value;
        selectEl.selectedIndex = match.index;
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        selectEl.dispatchEvent(new Event('input', { bubbles: true }));
        return { success: true };
      }
      return { success: false, error: 'Dropdown option not found' };
    }

    const trigger = container.querySelector('[role="listbox"], [role="combobox"], .form-dropdown') || container;
    trigger.scrollIntoView({ block: 'center' });
    trigger.click();
    await sleep(200);

    const options = Array.from(document.querySelectorAll('[role="option"], .form-dropdown option, li, button'));
    for (const opt of options) {
      const text = normalize(opt.getAttribute?.('aria-label') || opt.textContent || opt.value || '');
      if (!text) continue;
      if (text === target || text.includes(target) || target.includes(text)) {
        opt.scrollIntoView({ block: 'center' });
        await sleep(60);
        opt.click();
        await sleep(120);
        return { success: true };
      }
    }
    return { success: false, error: 'Dropdown option not found' };
  }



  async function fillJotformDate(container, value) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    if (!value) return { success: false, error: 'No DOB value' };

    /* =====================================
       STEP 1: Parse ISO date (2004-07-28)
    ===================================== */
    let year = '', month = '', day = '';
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (m) {
      year = m[1];
      month = m[2];
      day = m[3];
    } else {
      const d = new Date(value);
      if (!isNaN(d)) {
        year = String(d.getFullYear());
        month = String(d.getMonth() + 1).padStart(2, '0');
        day = String(d.getDate()).padStart(2, '0');
      }
    }

    if (!year || !month || !day) {
      return { success: false, error: 'Invalid date format' };
    }

    /* =====================================
       🔥 STEP 2: Find Jotform LITE input
    ===================================== */
    const liteInput = container.querySelector(
      'input[id^="lite_mode_"], input[data-format="mmddyyyy"]'
    );

    if (!liteInput) {
      return { success: false, error: 'Lite DOB input not found' };
    }

    const formatted = `${month}-${day}-${year}`; // MM-DD-YYYY

    /* =====================================
       🔥 STEP 3: HARD RESET + HUMAN TYPE
    ===================================== */
    liteInput.scrollIntoView({ block: 'center' });
    liteInput.focus();
    await sleep(120);

    // Clear fully
    liteInput.value = '';
    liteInput.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(80);

    // Type char-by-char with keydown + keyup
    for (const ch of formatted) {
      liteInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: ch, bubbles: true })
      );
      liteInput.value += ch;
      liteInput.dispatchEvent(new Event('input', { bubbles: true }));
      liteInput.dispatchEvent(
        new KeyboardEvent('keyup', { key: ch, bubbles: true })
      );
      await sleep(60);
    }

    // 🔥 Force Jotform internal validation
    liteInput.dispatchEvent(new Event('change', { bubbles: true }));
    liteInput.dispatchEvent(new Event('focusout', { bubbles: true }));
    liteInput.blur();

    await sleep(200);

    /* =====================================
       🔥 STEP 4: Calendar icon click (CRITICAL)
    ===================================== */
    const calendarBtn = container.querySelector(
      'button[id*="pick"], button[aria-label*="Choose Date"]'
    );

    if (calendarBtn) {
      calendarBtn.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true })
      );
      calendarBtn.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true })
      );
      calendarBtn.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await sleep(120);
    }

    /* =====================================
       🔥 STEP 5: FINAL VALIDATION CHECK
    ===================================== */
    if (liteInput.value !== formatted) {
      return { success: false, error: 'DOB not committed' };
    }

    return { success: true };
  }


  // async function fillJotformDate(container, value) {
  //   const sleep = ms => new Promise(r => setTimeout(r, ms));

  //   if (!value) return { success: false, error: 'No date value' };

  //   /* =====================================
  //      STEP 1: Parse ISO date (2004-07-28)
  //   ===================================== */
  //   let year = '', month = '', day = '';

  //   const m = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  //   if (m) {
  //     year = m[1];
  //     month = m[2];
  //     day = m[3];
  //   } else {
  //     const d = new Date(value);
  //     if (!isNaN(d)) {
  //       year = String(d.getFullYear());
  //       month = String(d.getMonth() + 1).padStart(2, '0');
  //       day = String(d.getDate()).padStart(2, '0');
  //     }
  //   }

  //   if (!year || !month || !day) {
  //     return { success: false, error: 'Invalid date format' };
  //   }

  //   /* =====================================
  //      🔥 STEP 2: HANDLE JOTFORM LITE MODE
  //      (THIS WAS THE MISSING PIECE)
  //   ===================================== */
  //   const liteInput = container.querySelector(
  //     'input[id^="lite_mode_"], input[data-format="mmddyyyy"]'
  //   );

  //   if (liteInput) {
  //     const formatted = `${month}-${day}-${year}`; // MM-DD-YYYY

  //     liteInput.scrollIntoView({ block: 'center' });
  //     liteInput.focus();
  //     await sleep(80);

  //     // clear first
  //     liteInput.value = '';
  //     liteInput.dispatchEvent(new Event('input', { bubbles: true }));

  //     // type slowly (Jotform strict)
  //     for (const ch of formatted) {
  //       liteInput.value += ch;
  //       liteInput.dispatchEvent(
  //         new KeyboardEvent('keydown', { key: ch, bubbles: true })
  //       );
  //       liteInput.dispatchEvent(new Event('input', { bubbles: true }));
  //       await sleep(35);
  //     }

  //     liteInput.dispatchEvent(new Event('change', { bubbles: true }));
  //     liteInput.blur();
  //     await sleep(120);

  //     return { success: true };
  //   }

  //   /* =====================================
  //      STEP 3: FALLBACK – month/day/year
  //      (rare case)
  //   ===================================== */
  //   const monthEl = container.querySelector('[id*="month"]');
  //   const dayEl = container.querySelector('[id*="day"]');
  //   const yearEl = container.querySelector('[id*="year"]');

  //   const typeValue = async (el, val) => {
  //     if (!el || !val) return;
  //     el.focus();
  //     el.value = '';
  //     el.dispatchEvent(new Event('input', { bubbles: true }));
  //     for (const ch of val) {
  //       el.value += ch;
  //       el.dispatchEvent(new Event('input', { bubbles: true }));
  //       await sleep(30);
  //     }
  //     el.dispatchEvent(new Event('change', { bubbles: true }));
  //     el.blur();
  //   };

  //   if (monthEl) await typeValue(monthEl, month);
  //   if (dayEl) await typeValue(dayEl, day);
  //   if (yearEl) await typeValue(yearEl, year);

  //   return { success: true };
  // }



  // async function fillJotformDate(container, value) {
  //   const sleep = ms => new Promise(r => setTimeout(r, ms));
  //   const normalize = s => String(s || '').toLowerCase().trim();

  //   let day = '', month = '', year = '';

  //   // ---------- PARSE DATE ----------
  //   if (value) {
  //     const str = String(value).trim();
  //     let m;

  //     if (m = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/)) {
  //       day = m[1]; month = m[2]; year = m[3];
  //     } else if (m = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/)) {
  //       year = m[1]; month = m[2]; day = m[3];
  //     } else {
  //       const d = new Date(str);
  //       if (!isNaN(d)) {
  //         day = String(d.getDate());
  //         month = String(d.getMonth() + 1);
  //         year = String(d.getFullYear());
  //       }
  //     }
  //   }

  //   day = day.padStart(2, '0');
  //   month = month.padStart(2, '0');

  //   // ---------- FIND INPUTS ----------
  //   const monthEl = container.querySelector('[name*="month"], [id*="month"], [aria-label*="month" i]');
  //   const dayEl   = container.querySelector('[name*="day"], [id*="day"], [aria-label*="day" i]');
  //   const yearEl  = container.querySelector('[name*="year"], [id*="year"], [aria-label*="year" i]');

  //   if (!monthEl && !dayEl && !yearEl) {
  //     return { success: false, error: 'DOB inputs not found' };
  //   }

  //   // ---------- HELPERS ----------
  //   const typeValue = async (el, val) => {
  //     if (!el || !val) return;

  //     el.scrollIntoView({ block: 'center' });
  //     el.focus();
  //     await sleep(60);

  //     // clear existing
  //     el.value = '';
  //     el.dispatchEvent(new Event('input', { bubbles: true }));

  //     // type char by char (Jotform needs this)
  //     for (const ch of val) {
  //       el.value += ch;
  //       el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
  //       el.dispatchEvent(new Event('input', { bubbles: true }));
  //       await sleep(40);
  //     }

  //     el.dispatchEvent(new Event('change', { bubbles: true }));
  //     el.blur();
  //     await sleep(80);
  //   };

  //   const selectValue = async (el, val) => {
  //     if (!el || !val) return;

  //     el.scrollIntoView({ block: 'center' });
  //     el.focus();
  //     el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  //     await sleep(80);

  //     const opts = [...el.options];
  //     const match = opts.find(o =>
  //       normalize(o.value) === normalize(val) ||
  //       normalize(o.text) === normalize(val)
  //     );

  //     if (match) {
  //       match.selected = true;
  //       el.value = match.value;
  //       el.dispatchEvent(new Event('change', { bubbles: true }));
  //     }

  //     el.blur();
  //     await sleep(80);
  //   };

  //   // ---------- FILL IN CORRECT ORDER ----------
  //   if (monthEl?.tagName === 'SELECT') await selectValue(monthEl, month);
  //   else await typeValue(monthEl, month);

  //   if (dayEl?.tagName === 'SELECT') await selectValue(dayEl, day);
  //   else await typeValue(dayEl, day);

  //   if (yearEl?.tagName === 'SELECT') await selectValue(yearEl, year);
  //   else await typeValue(yearEl, year);

  //   return { success: true };
  // }


  // Clean label text



  function cleanLabel(text) {
    if (!text) return '';
    return text
      .replace(/&nbsp;/g, ' ')   // &nbsp; ko normal space se badle
      .replace(/\n/g, ' ')
      .replace(/\s+/g, ' ')      // multiple spaces ko single space mein badle
      .replace(/\*/g, '')        // required star hataye
      .replace(/\bRequired\b/gi, '') // "Required" shabd ko label se hatayein
      .replace(/^\s*Required question\s*$/i, '')
      .replace(/Single line text\.\s*/gi, '') // Remove MS Forms artifacts
      .replace(/Multi line text\.\s*/gi, '')
      .replace(/^\d+\.\s*/, '')  // Optionally remove leading numbers like "1. "
      .trim();
  }

  // Keep the number prefix in label but clean other stuff
  function cleanLabelKeepNumber(text) {
    if (!text) return '';
    return text
      .replace(/\*/g, '')
      .replace(/\n/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^\s*Required question\s*$/i, '')
      .replace(/Single line text\.\s*/gi, '')
      .replace(/Multi line text\.\s*/gi, '')
      .trim();
  }

  // Check if field is required
  function isRequired(element, labelText, container) {
    if (!element && !container) return labelText?.includes('*') || false;

    // Check element attributes
    if (element) {
      if (element.required ||
        element.getAttribute('aria-required') === 'true' ||
        element.hasAttribute('required')) {
        return true;
      }
    }

    // Check label text
    if (labelText?.includes('*')) return true;

    // Check container for required indicators
    if (container) {
      // MS Forms uses specific required indicator
      if (container.querySelector('[class*="required"], .img-field, [aria-required="true"]')) {
        return true;
      }
      // Check for "Required" text
      const requiredText = container.querySelector('.required-indicator, .required');
      if (requiredText) return true;
    }

    return false;
  }

  // ============ PLATFORM DETECTION ============

  function detectPlatform() {
    const url = window.location.href;
    const hostname = window.location.hostname;

    if (hostname.includes('airtable.com')) return 'airtable';
    if (hostname.includes('f6s.com')) return 'f6s';
    if (hostname.includes('docs.google.com') && url.includes('/forms/')) return 'google-forms';
    if (hostname.includes('forms.office.com') || hostname.includes('forms.microsoft.com')) return 'microsoft-forms';
    if (hostname.includes('tally.so')) return 'tally';
    if (hostname.includes('typeform.com') || isTypeformLikePage()) return 'typeform';
    if (hostname.includes('jotform.com')) return 'jotform';
    if (hostname.includes('ycombinator.com')) return 'ycombinator';
    if (hostname.includes('ssc.gov.in')) return 'ssc';
    if (hostname.includes('rrbapply.gov.in')) return 'rrb';
    if (hostname.includes('accubate.app') || hostname.includes('accubate.com')) return 'accubate';
    if (hostname.includes('notion.site')) return 'notion';
    if (hostname.includes('zohopublic.in') || hostname.includes('forms.zoho.com')) return 'zoho';
    if (hostname.includes('fillout.com')) return 'fillout';

    // Check for common frameworks
    if (document.querySelector('[ng-version]') || document.querySelector('[_ngcontent]')) return 'angular';
    if (document.querySelector('[data-reactroot]') || document.querySelector('[data-react-helmet]')) return 'react';

    return 'generic';
  }

  // ============ GOOGLE FORMS SAFETY (file upload / formResponse) ============
  // Do NOT traverse, read, or interact with file inputs or their parents;
  // they can trigger "File unavailable" and "Error in protected function".
  // If any MutationObservers are added later, disconnect them when file upload is detected.

  function isGoogleFormsFormResponsePage() {
    // Check if this is the SUBMITTED confirmation page, not the filling page.
    // Normal form filling URL also contains /formResponse, so we check for actual submission confirmation UI.
    if (
      !window.location.hostname.includes('docs.google.com') ||
      !window.location.pathname.includes('/forms/')
    ) {
      return false;
    }
    // After submission, Google Forms shows confirmation message and hides the form fields
    const confirmationMessage = document.querySelector(
      '.freebirdFormviewerViewResponseConfirmationMessage, ' +
      '.freebirdFormviewerViewResponseLinksContainer, ' +
      '[data-response-submitted], ' +
      '.freebirdMaterialHeaderBannerSuccessText'
    );
    if (confirmationMessage) return true;
    // Also check if there are NO form fields visible (submission complete)
    const hasFormFields = document.querySelector(
      '[role="listitem"], .freebirdFormviewerComponentsQuestionBaseRoot, .geS5n, ' +
      'input:not([type="hidden"]):not([type="file"]), textarea, [role="listbox"], [role="radiogroup"]'
    );
    // If URL has formResponse but no form fields, it's likely the confirmation page
    if (window.location.pathname.includes('/formResponse') && !hasFormFields) {
      return true;
    }
    return false;
  }

  /** Detect file upload on page without touching file inputs or their containers. */
  function hasGoogleFormsFileUpload() {
    if (!window.location.hostname.includes('docs.google.com') || !window.location.pathname.includes('/forms/')) {
      return false;
    }
    try {
      // Only check main document; do NOT access iframes (protected).
      const hasFileInput = document.querySelector('input[type="file"]') !== null;
      if (hasFileInput) return true;
      // Google Forms file-upload question container (existence check only).
      const hasFileUploadSection = document.querySelector('.freebirdFormviewerComponentsQuestionFileupload, [class*="Fileupload"], [data-file-upload]') !== null;
      return !!hasFileUploadSection;
    } catch (e) {
      return false;
    }
  }

  function getBlockedFormData(reason) {
    return {
      total_fields: 0,
      required_fields_count: 0,
      page_url: window.location.href,
      page_signature: null,
      page_title: document.title,
      timestamp: new Date().toISOString(),
      platform: 'google-forms',
      fields: [],
      _blocked: reason
    };
  }

  // ============ GOOGLE FORMS PAGE SIGNATURE ============

  function hashString(input) {
    let hash = 5381;
    for (let i = 0; i < input.length; i++) {
      hash = ((hash << 5) + hash) + input.charCodeAt(i);
      hash = hash >>> 0; // force unsigned 32-bit
    }
    return hash.toString(16);
  }

  function getGoogleFormsPageSignature() {
    const pageHistory = document.querySelector('input[name="pageHistory"]')?.value || '';
    const sectionId = document.querySelector('input[name="sectionId"]')?.value || '';

    const entryFields = Array.from(document.querySelectorAll(
      'input[name^="entry."], textarea[name^="entry."], select[name^="entry."]'
    ));
    const entryIds = entryFields
      .map(el => (el.getAttribute('name') || '').replace('entry.', ''))
      .filter(Boolean);

    const firstEntryId = entryIds[0] || '';
    const lastEntryId = entryIds[entryIds.length - 1] || '';

    if (!pageHistory && !sectionId && !firstEntryId && !lastEntryId) {
      return null;
    }

    const signatureSource = `${pageHistory}${sectionId}${firstEntryId}${lastEntryId}`;
    return hashString(signatureSource);
  }

  // ============ TALLY PAGE SIGNATURE ============

  function getTallyPageSignature() {
    if (!window.location.hostname.includes('tally.so')) return null;

    let pageIndex = null;

    // 1) Try to read explicit page/step index attributes if Tally exposes them
    const attrSelectors = [
      '[data-page-index]',
      '[data-step-index]',
      '[data-step]',
      '[data-page]'
    ];

    for (const sel of attrSelectors) {
      const el = document.querySelector(sel);
      if (!el) continue;

      const val =
        el.getAttribute('data-page-index') ||
        el.getAttribute('data-step-index') ||
        el.getAttribute('data-step') ||
        el.getAttribute('data-page');

      if (!val) continue;
      const n = parseInt(val, 10);
      if (!isNaN(n)) {
        pageIndex = n;
        break;
      }
    }

    // 2) Try to parse "Page X of Y" / "Step X of Y" style progress text
    if (pageIndex == null) {
      const candidates = Array.from(
        document.querySelectorAll('[aria-label], [class*="progress"], [data-testid*="progress"], header, footer')
      );
      for (const el of candidates) {
        const txt =
          (el.getAttribute('aria-label') || el.textContent || '').toLowerCase();
        if (!txt) continue;
        const m = txt.match(/\b(?:step|page)\s+(\d+)\s*(?:\/|\sof\s)\s*\d+/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (!isNaN(n)) {
            pageIndex = n;
            break;
          }
        }
      }
    }

    if (pageIndex != null) {
      // Stable human-readable signature like "tally-page-2"
      return `tally-page-${pageIndex}`;
    }

    // 3) Fallback: hash visible Tally block labels so each page still gets a stable signature
    try {
      const blocks = Array.from(document.querySelectorAll('.tally-block')).filter(
        b => isVisible(b) && !hasHiddenAncestor(b)
      );
      const labelParts = blocks
        .map(b => {
          try {
            return cleanLabelKeepNumber(getTallyLabel(b) || '');
          } catch {
            return '';
          }
        })
        .filter(Boolean);

      if (labelParts.length) {
        return 'tally-' + hashString(labelParts.join('|'));
      }
    } catch (e) {
      console.warn('getTallyPageSignature fallback failed:', e);
    }

    return null;
  }

  // ============ ACCUBATE PAGE SIGNATURE ============

  /**
   * Strip tracking/session query params so URLs that differ only in UTM/session
   * params still map to the same cache key.
   * Example: https://accubate.app/ext/form/3861/1/apply?ref=x → same base URL
   */
  function normalizeUrl(url) {
    try {
      const u = new URL(url);
      // Remove common noise params that don't change page content
      const noiseParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term',
        'utm_content', 'ref', 'source', 'fbclid', 'gclid', '_ga'];
      noiseParams.forEach(p => u.searchParams.delete(p));
      // Normalize trailing slash
      let path = u.pathname.replace(/\/+$/, '') || '/';
      return `${u.protocol}//${u.host}${path}${u.search === '?' ? '' : u.search}`;
    } catch (e) {
      return url;
    }
  }

  /**
   * Append ::page=<signature> suffix so each page of a single-URL multi-page form
   * gets a distinct cache entry.
   * Example: "https://accubate.app/ext/form/3861/1/apply::page=accubate:step_0"
   */
  function normalizeUrlWithPage(url, pageSignature) {
    if (!pageSignature) return normalizeUrl(url);
    return `${normalizeUrl(url)}::page=${pageSignature}`;
  }

  /**
   * Detect which step (0-indexed) of the Accubate multi-page form is currently
   * active by inspecting the step-indicator DOM.
   *
   * Accubate renders a horizontal step bar where each step is a
   *   <div data-step-index="N"> wrapper.
   * The ACTIVE step contains one of:
   *   • <span class="text-blue-600">   (blue = selected/active)
   *   • <span class="animate-pulse">    (pulsing = loading/current)
   *
   * Returns the numeric index (0, 1, 2, …) or null if not detectable.
   */
  function detectAccubateStepIndexForSignature() {
    // Strategy 1: blue-highlighted step indicator
    const blueSpan = document.querySelector('div[data-step-index] span.text-blue-600');
    if (blueSpan) {
      const wrapper = blueSpan.closest('div[data-step-index]');
      if (wrapper) {
        const idx = parseInt(wrapper.getAttribute('data-step-index'), 10);
        if (!isNaN(idx)) {
          console.log('[Accubate Sig] Strategy 1 (text-blue-600): step index =', idx);
          return idx;
        }
      }
    }

    // Strategy 2: animate-pulse (busy/current)
    const pulseSpan = document.querySelector('div[data-step-index] span.animate-pulse');
    if (pulseSpan) {
      const wrapper = pulseSpan.closest('div[data-step-index]');
      if (wrapper) {
        const idx = parseInt(wrapper.getAttribute('data-step-index'), 10);
        if (!isNaN(idx)) {
          console.log('[Accubate Sig] Strategy 2 (animate-pulse): step index =', idx);
          return idx;
        }
      }
    }

    // Strategy 3: aria-current="step" on any element inside [data-step-index]
    const ariaStep = document.querySelector('div[data-step-index] [aria-current="step"]');
    if (ariaStep) {
      const wrapper = ariaStep.closest('div[data-step-index]');
      if (wrapper) {
        const idx = parseInt(wrapper.getAttribute('data-step-index'), 10);
        if (!isNaN(idx)) {
          console.log('[Accubate Sig] Strategy 3 (aria-current): step index =', idx);
          return idx;
        }
      }
    }

    // Strategy 4: Lowest data-step-index that has a blue/active class anywhere inside it
    const allStepDivs = Array.from(document.querySelectorAll('div[data-step-index]'));
    for (const div of allStepDivs) {
      const hasActive =
        div.querySelector('span.text-blue-600, [class*="active"], [class*="current"], [aria-selected="true"]');
      if (hasActive) {
        const idx = parseInt(div.getAttribute('data-step-index'), 10);
        if (!isNaN(idx)) {
          console.log('[Accubate Sig] Strategy 4 (generic active): step index =', idx);
          return idx;
        }
      }
    }

    // Strategy 5: Fallback — hash the visible question IDs on the current page
    // so each page still gets a stable (though non-numeric) signature
    try {
      const visibleQuestions = Array.from(document.querySelectorAll('[id^="question-"]'))
        .filter(el => isVisible(el))
        .map(el => el.id);
      if (visibleQuestions.length > 0) {
        const h = hashString(visibleQuestions.join('|'));
        console.log('[Accubate Sig] Strategy 5 (question hash) fallback: hash =', h);
        return `hash_${h}`; // string, not number — handled below
      }
    } catch (e) {
      console.warn('[Accubate Sig] Fallback hash failed:', e);
    }

    console.warn('[Accubate Sig] Could not detect step index — signature will be null');
    return null;
  }

  /**
   * Main entry point: returns a stable page-level signature string for an
   * Gust multi-page form.
   *
   * Pulls the active step from the left sidebar (.list-group-item.active).
   */
  function getGustPageSignature() {
    if (!window.location.hostname.includes('gust.com')) {
      return null;
    }
    const activeItem = document.querySelector('.list-group-item.active span, .list-group-item .active span');
    if (activeItem && activeItem.textContent) {
      const stepName = activeItem.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      const signature = `gust:${stepName}`;
      console.log('[Gust Sig] Page signature:', signature);
      return signature;
    }
    return null;
  }

  /**
   * Main entry point: returns a stable page-level signature string for an
   * Accubate multi-page form.
   *
   * Numeric step → "accubate:step_0", "accubate:step_1", …
   * Hash fallback  → "accubate:hash_1a2b3c4d"
   * Not detectable → null  (falls back to URL-only cache key)
   */
  function getAccubatePageSignature() {
    if (!window.location.hostname.includes('accubate.app') &&
      !window.location.hostname.includes('accubate.com')) {
      return null;
    }
    const stepIndex = detectAccubateStepIndexForSignature();
    if (stepIndex === null || stepIndex === undefined) return null;

    // stepIndex could be a number (0, 1, 2) or string ("hash_xxxx")
    const suffix = String(stepIndex).startsWith('hash_')
      ? stepIndex
      : `step_${stepIndex}`;

    const signature = `accubate:${suffix}`;
    console.log('[Accubate Sig] Page signature:', signature);
    return signature;
  }

  // ============ MICROSOFT FORMS EXTRACTOR ============

  function extractMicrosoftForms() {
    const fields = [];

    // MS Forms uses question containers with data-automation-id="questionItem"
    const questionContainers = document.querySelectorAll('[data-automation-id="questionItem"]');

    // Fallback to #question-list > div if no questionItem found
    const containers = questionContainers.length > 0
      ? questionContainers
      : document.querySelectorAll('#question-list > div');

    containers.forEach((container, index) => {
      let label = '';
      let isReq = false;
      let fieldType = 'text';
      let options = [];
      let inputElement = null;
      let selectorCSS = '';

      // Get label - MS Forms specific structure
      // The question title is in [data-automation-id="questionTitle"]
      const questionTitle = container.querySelector('[data-automation-id="questionTitle"]');
      if (questionTitle) {
        // Get the text content span inside text-format-content, but not the ordinal number
        const textContent = questionTitle.querySelector('.text-format-content');
        if (textContent) {
          // Get only the span with the actual question text
          const textSpan = textContent.querySelector('span');
          if (textSpan) {
            label = textSpan.textContent.trim();
          } else {
            label = textContent.textContent.trim();
          }
        }

        // If still no label, try the whole title but clean it
        if (!label) {
          // Clone to avoid modifying the DOM
          const clone = questionTitle.cloneNode(true);
          // Remove the ordinal (1., 2., etc.)
          const ordinal = clone.querySelector('[data-automation-id="questionOrdinal"]');
          if (ordinal) ordinal.remove();
          // Remove the info text (Single line text, etc.)
          const info = clone.querySelector('[id^="QuestionInfo"]');
          if (info) info.remove();
          label = clone.textContent.trim();
        }
      }

      // Clean up the label - remove "Single line text.", etc.
      label = label
        .replace(/Single line text\.\s*/gi, '')
        .replace(/Multi line text\.\s*/gi, '')
        .replace(/Single choice\.\s*/gi, '')
        .replace(/Multiple choice\.\s*/gi, '')
        .trim();

      // Check for required indicator
      const requiredIndicator = container.querySelector('[data-automation-id="requiredStar"], [aria-label*="Required"]');
      isReq = !!requiredIndicator;

      // Find input elements - MS Forms uses data-automation-id for inputs
      const textInput = container.querySelector('[data-automation-id="textInput"], input[type="text"]:not([type="radio"]):not([type="checkbox"])');
      const textArea = container.querySelector('textarea, [data-automation-id="textArea"]');
      const radioGroup = container.querySelector('[role="radiogroup"]');
      const radioInputs = container.querySelectorAll('input[type="radio"]');
      const checkboxInputs = container.querySelectorAll('input[type="checkbox"]');
      const selectEl = container.querySelector('select, [data-automation-id="dropdown"]');
      const dateInput = container.querySelector('input[type="date"], [data-automation-id="dateInput"]');
      const fileInput = container.querySelector('input[type="file"], [data-automation-id="fileInput"]');

      if (textInput) {
        inputElement = textInput;
        fieldType = 'text';
        selectorCSS = getSelector(textInput);
      } else if (textArea) {
        inputElement = textArea;
        fieldType = 'textarea';
        selectorCSS = getSelector(textArea);
      } else if (radioGroup || radioInputs.length > 0) {
        fieldType = 'radio';

        // Get options from choice items
        const choiceItems = container.querySelectorAll('[data-automation-id="choiceItem"]');
        if (choiceItems.length > 0) {
          choiceItems.forEach(item => {
            // The value is in data-automation-value attribute on the radio span
            const radioSpan = item.querySelector('[data-automation-value]');
            const optValue = radioSpan?.getAttribute('data-automation-value') || '';

            // The label text is in the span after the radio
            const labelSpan = item.querySelector('.text-format-content, [id^="QuestionChoiceOption"]');
            const optText = labelSpan?.textContent?.trim() || optValue;

            if (optText) {
              const radioInput = item.querySelector('input[type="radio"]');
              options.push({
                text: optText,
                value: optValue || optText,
                selected: radioInput?.checked || false
              });
            }
          });
        } else {
          // Fallback to standard radio extraction
          radioInputs.forEach(radio => {
            const optText = radio.value || '';
            if (optText) {
              options.push({
                text: optText,
                value: optText,
                selected: radio.checked
              });
            }
          });
        }

        selectorCSS = radioGroup ? getSelector(radioGroup) : getSelector(radioInputs[0]);
        inputElement = radioInputs[0];
      } else if (checkboxInputs.length > 0) {
        fieldType = 'checkbox';

        const choiceItems = container.querySelectorAll('[data-automation-id="choiceItem"]');
        if (choiceItems.length > 0) {
          choiceItems.forEach(item => {
            const checkSpan = item.querySelector('[data-automation-value]');
            const optValue = checkSpan?.getAttribute('data-automation-value') || '';
            const labelSpan = item.querySelector('.text-format-content');
            const optText = labelSpan?.textContent?.trim() || optValue;

            if (optText) {
              const checkInput = item.querySelector('input[type="checkbox"]');
              options.push({
                text: optText,
                value: optValue || optText,
                selected: checkInput?.checked || false
              });
            }
          });
        } else {
          checkboxInputs.forEach(checkbox => {
            options.push({
              text: checkbox.value,
              value: checkbox.value,
              selected: checkbox.checked
            });
          });
        }

        selectorCSS = getSelector(checkboxInputs[0]);
        inputElement = checkboxInputs[0];
      } else if (selectEl) {
        inputElement = selectEl;
        fieldType = 'select';
        if (selectEl.options) {
          Array.from(selectEl.options).forEach(opt => {
            options.push({
              text: opt.text,
              value: opt.value,
              selected: opt.selected
            });
          });
        }
        selectorCSS = getSelector(selectEl);
      } else if (dateInput) {
        inputElement = dateInput;
        fieldType = 'date';
        selectorCSS = getSelector(dateInput);
      } else if (fileInput) {
        inputElement = fileInput;
        fieldType = 'file';
        selectorCSS = getSelector(fileInput);
      }

      // Skip if no field found
      if (!inputElement && options.length === 0) {
        return;
      }

      // Skip if no label
      if (!label) {
        label = `Field ${index + 1}`;
      }

      const fieldData = {
        label: label,
        selector_id: inputElement?.id || null,
        selector_name: inputElement?.name || null,
        selector_css: selectorCSS || getSelector(container),
        tag_name: inputElement?.tagName?.toLowerCase() || 'div',
        input_type: fieldType,
        options: options.length > 0 ? options : null,
        required: isReq,
        placeholder: inputElement?.placeholder || '',
        validation: {
          required: isReq,
          minLength: inputElement?.minLength > -1 ? inputElement.minLength : null,
          maxLength: inputElement?.maxLength > -1 ? inputElement.maxLength : null,
          pattern: inputElement?.pattern || null
        },
        current_value: inputElement?.value || '',
        disabled: inputElement?.disabled || false,
        readonly: inputElement?.readOnly || false,
        class: inputElement?.className || null,
        autocomplete: inputElement?.autocomplete || null,
        platform: 'microsoft-forms'
      };

      fields.push(fieldData);
    });

    return fields;
  }

  // ============ NOTION FORMS EXTRACTOR ============
  function extractNotionForms() {
    const fields = [];
    const containers = document.querySelectorAll('main div[style*="margin-top"], fieldset');

    containers.forEach((container, index) => {
      let label = '';
      const titleEl = container.querySelector('h2.form-question-title, legend.form-question-title, h2, legend');
      if (!titleEl) return;

      label = cleanLabel(titleEl.textContent);

      let fieldType = 'text';
      let inputElement = null;
      let options = [];

      // 1) Dropdown / select
      const nativeSelect = container.querySelector('select');
      const customSelect =
        container.querySelector('[role="combobox"]') ||
        container.querySelector('[role="button"][aria-haspopup="listbox"]') ||
        container.querySelector('button[aria-haspopup="listbox"]') ||
        container.querySelector('[role="listbox"]');
      if (nativeSelect || customSelect) {
        fieldType = 'select';
        inputElement = nativeSelect || customSelect;
        if (nativeSelect && nativeSelect.options) {
          options = Array.from(nativeSelect.options)
            .map(opt => ({
              text: cleanLabel(opt.textContent || ''),
              value: opt.value || cleanLabel(opt.textContent || ''),
              selected: opt.selected
            }))
            .filter(opt => opt.text);
        }
      }

      // 2) Radio group
      if (!inputElement) {
        const radioInputs = Array.from(container.querySelectorAll('input[type="radio"], [role="radio"]'));
        if (radioInputs.length > 0) {
          fieldType = 'radio';
          inputElement = radioInputs[0];
          options = radioInputs
            .map(radio => {
              const rawText =
                radio.getAttribute('aria-label') ||
                radio.closest('label')?.textContent ||
                radio.parentElement?.textContent ||
                radio.textContent ||
                radio.value ||
                '';
              const optionText = cleanLabel(rawText);
              return {
                text: optionText,
                value: radio.value || optionText,
                selected: !!radio.checked || radio.getAttribute('aria-checked') === 'true'
              };
            })
            .filter(opt => opt.text);
        }
      }

      // 3) Checkbox group
      if (!inputElement) {
        const checkboxInputs = Array.from(container.querySelectorAll('input[type="checkbox"], [role="checkbox"]'));
        if (checkboxInputs.length > 0) {
          fieldType = 'checkbox';
          inputElement = checkboxInputs[0];
          options = checkboxInputs
            .map(cb => {
              const rawText =
                cb.getAttribute('aria-label') ||
                cb.closest('label')?.textContent ||
                cb.parentElement?.textContent ||
                cb.textContent ||
                cb.value ||
                '';
              const optionText = cleanLabel(rawText);
              return {
                text: optionText,
                value: cb.value || optionText,
                selected: !!cb.checked || cb.getAttribute('aria-checked') === 'true'
              };
            })
            .filter(opt => opt.text);
        }
      }

      // 4) Date
      if (!inputElement && (
        label.toLowerCase().includes('date') ||
        container.querySelector('input[type="date"]') ||
        container.querySelector('[data-testid="property-value"]')
      )) {
        inputElement =
          container.querySelector('input[type="date"]') ||
          container.querySelector('[role="button"], [data-testid="property-value"]');
        fieldType = 'date';
      }

      // 5) Textarea / text-like inputs
      if (!inputElement) {
        const textInput = container.querySelector(
          'textarea, input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"])'
        );
        if (textInput) {
          inputElement = textInput;
          fieldType = textInput.tagName.toLowerCase() === 'textarea'
            ? 'textarea'
            : (textInput.type || 'text');
        }
      }

      // 6) File upload
      if (!inputElement && container.textContent.includes('Upload')) {
        fieldType = 'file';
        inputElement = container.querySelector('svg.arrowPageUp')?.closest('div[role="button"]');
      }

      if (inputElement || options.length > 0) {
        fields.push({
          label: label,
          selector_css: getSelector(inputElement || container),
          tag_name: inputElement?.tagName?.toLowerCase() || 'div',
          input_type: fieldType,
          options: options.length > 0 ? options : null,
          required: false,
          placeholder: inputElement?.placeholder || '',
          current_value: inputElement?.value || cleanLabel(inputElement?.textContent || ''),
          platform: 'notion'
        });
      }
    });
    return fields;
  }


  // ============ FINETUNED ACCUBATE FORMS EXTRACTOR ============

  function extractFieldDescriptionAndLimit(element, labelText) {
    let description = '';
    let remaining = '';

    // 1) aria-describedby support (generic HTML forms)
    const describedBy = element.getAttribute('aria-describedby');
    if (describedBy) {
      const ids = describedBy.split(/\s+/);
      const parts = [];
      ids.forEach(id => {
        const node = document.getElementById(id);
        if (node && node.textContent) {
          parts.push(node.textContent.trim());
        }
      });
      if (parts.length > 0) {
        description = parts.join(' ');
      }
    }

    // 2) Accubate-style helper text inside question container
    const questionContainer =
      element.closest('div[id^="question-"]') ||
      element.closest('.pb-5.space-y-2') ||
      element.closest('.space-y-2');

    if (questionContainer) {
      const helperCandidates = questionContainer.querySelectorAll('div, span, p, small, .float-right, [class*="error"], [class*="invalid"]');
      for (const node of helperCandidates) {
        if (node === element) continue;
        const text = (node.textContent || '').trim();
        if (!text) continue;

        // Remaining / Exceeded character pattern (High precision dynamic calculation)
        if (/character\(s\)\s+remaining/i.test(text)) {
          const match = text.match(/(\d+)/);
          if (match) {
            const remainingNum = parseInt(match[1]);
            let currentLen = element?.value ? element.value.length : 0;
            if (element?.tagName === 'DIV' && element?.classList.contains('ql-editor')) {
              currentLen = element.innerText.length;
            }
            remaining = `Limit: ${currentLen + remainingNum} characters`;
          }
        } else if (/character\(s\)\s+exceeded/i.test(text)) {
          const match = text.match(/(\d+)/);
          if (match) {
            const exceededNum = parseInt(match[1]);
            let currentLen = element?.value ? element.value.length : 0;
            if (element?.tagName === 'DIV' && element?.classList.contains('ql-editor')) {
              currentLen = element.innerText.length;
            }
            const maxLen = currentLen - exceededNum;
            if (maxLen > 0) {
              remaining = `Limit: ${maxLen} characters`;
            }
          }
        } else if (/chars?\s+left/i.test(text) ||
          /\d+\s*\/\s*\d+/.test(text) ||
          /not more than\s+\d+/i.test(text) ||
          /max\s+\d+\s+words?/i.test(text)
        ) {
          remaining = text;
        }

        // Generic short helper/description text (skip labels themselves)
        if (!remaining && text.length > 3 && text.length <= 250) {
          const lower = text.toLowerCase();
          const isMostlyLabel = labelText && (
            lower === labelText.toLowerCase().trim() ||
            lower.includes(labelText.toLowerCase().trim()) ||
            /^[0-9\s]+$/.test(text)
          );

          if (!isMostlyLabel) {
            description = description || text;
          }
        }
      }
    }

    return {
      description,
      remainingCharacters: remaining
    };
  }

  function extractAccubateForms() {
    const fields = [];

    // Target all primary containers AND section headers
    // Section headers are often .text-lg, .font-semibold, or similar above question boxes
    const allContainers = Array.from(document.querySelectorAll('[id^="question-"], .pb-5.space-y-2, .text-lg.font-bold, .text-lg.font-semibold, .mb-4.text-xl'))
      .filter(c => isVisible(c));

    allContainers.forEach((container, index) => {
      // 0. CHECK IF THIS IS A SECTION HEADER (No inputs, just text like "Max 250 words")
      if (!container.querySelector('input, textarea, button, [role="combobox"], [role="radio"]')) {
        return;
      }

      // --- Label Extraction Logic ---
      const labelEl = container.querySelector('.text-base.font-medium, [for]');
      let mainLabel = labelEl ? labelEl.textContent.replace(/\s+/g, ' ').trim() : '';

      // "Required" text ya asterisk ko saaf karein
      mainLabel = mainLabel.replace(/\*|Required/gi, '').trim();

      // --- Description / Sub-label Extraction ---
      const primaryInput = container.querySelector('input, textarea, [role="combobox"], .ql-editor');
      let extraDesc = '';
      let extractedLimitText = '';

      if (primaryInput) {
        const { description, remainingCharacters } = extractFieldDescriptionAndLimit(primaryInput, mainLabel);
        extraDesc = description;
        extractedLimitText = remainingCharacters;
      }

      if (extraDesc && !mainLabel.toLowerCase().includes(extraDesc.toLowerCase())) {
        mainLabel += ` (${extraDesc})`;
      }
      if (extractedLimitText) {
        // limit text often contains "Limit:" already from extractFieldDescriptionAndLimit
        mainLabel += ` - [${extractedLimitText}]`;
      }

      // Pre-calculate maxLength/maxWords from label if possible
      let discoveredMaxLength = null;
      let discoveredMaxWords = null;

      const labelLower = mainLabel.toLowerCase();
      const charMatch = labelLower.match(/(?:max|limit|more than)\s*(\d+)\s*char/i);
      if (charMatch) discoveredMaxLength = parseInt(charMatch[1]);

      const wordMatch = labelLower.match(/(?:max|limit|more than)\s*(\d+)\s*word/i);
      if (wordMatch) discoveredMaxWords = parseInt(wordMatch[1]);


      // 2. CHECK FOR MULTI-ROW TABLE
      const table = container.querySelector('.multirow-table table');
      if (table) {
        const headers = Array.from(table.querySelectorAll('thead th'))
          .map(th => th.textContent.replace(/\*|Required/gi, '').trim())
          .filter(h => h !== "");

        const rows = table.querySelectorAll('tbody tr.table-row');
        rows.forEach((row, rowIndex) => {
          const cells = row.querySelectorAll('td');
          cells.forEach((cell, colIndex) => {
            if (colIndex >= headers.length) return; // Action columns skip karein

            const input = cell.querySelector('input, [role="combobox"], textarea');
            if (!input) return;

            const colLabel = headers[colIndex];
            const fieldLabel = `${mainLabel} - Row ${rowIndex + 1} - ${colLabel}`;

            let type = input.type || 'text';
            if (input.getAttribute('role') === 'combobox') type = 'select';
            if (cell.querySelector('.react-datepicker-wrapper')) type = 'date';

            fields.push({
              label: fieldLabel,
              selector_css: getSelector(input),
              tag_name: input.tagName.toLowerCase(),
              input_type: type,
              required: cell.textContent.includes('Required'),
              validation: {
                required: cell.textContent.includes('Required'),
                minLength: input?.minLength > -1 ? input.minLength : null,
                maxLength: input?.maxLength > -1 ? input.maxLength : (discoveredMaxLength || null),
                maxWords: discoveredMaxWords || null,
                pattern: input?.pattern || null
              },
              platform: 'accubate'
            });
          });
        });
        return; // Table process ho gayi, aage skip karein
      }

      // 3. CHECK FOR RADIO GROUPS
      const radioInputs = container.querySelectorAll('input[type="radio"]');
      if (radioInputs.length > 0) {
        const options = [];
        radioInputs.forEach(radio => {
          // Accubate: label text is in the sibling span/div of the radio input
          // Try multiple strategies: label element, sibling span, parent div text
          let optText = '';
          const labelEl = radio.id ? document.querySelector(`label[for="${radio.id}"]`) : null;
          if (labelEl) {
            optText = labelEl.textContent.trim();
          } else {
            const wrapper = radio.closest('.flex.items-start, .flex.items-center, label, .radio-option');
            if (wrapper) {
              // Get text excluding the radio input's own value
              const clone = wrapper.cloneNode(true);
              clone.querySelectorAll('input').forEach(i => i.remove());
              optText = clone.textContent.replace(/\s+/g, ' ').trim();
            }
            if (!optText) {
              optText = radio.parentElement?.nextElementSibling?.textContent?.trim() ||
                radio.closest('.flex-1')?.textContent?.trim() || '';
            }
          }
          // Fallback: use value only if it's not 'on' (default browser value)
          if (!optText || optText === 'on') optText = radio.value !== 'on' ? radio.value : '';
          options.push({
            text: optText,
            value: optText, // Use text as value so AI understands the option
            selected: radio.checked
          });
        });

        fields.push({
          label: mainLabel,
          selector_css: getSelector(radioInputs[0]),
          tag_name: 'input',
          input_type: 'radio',
          options: options,
          required: container.querySelector('.text-\\[var\\(--theme-error\\)\\]') !== null,
          validation: {
            required: container.querySelector('.text-\\[var\\(--theme-error\\)\\]') !== null,
            minLength: null,
            maxLength: discoveredMaxLength || null,
            maxWords: discoveredMaxWords || null,
            pattern: null
          },
          platform: 'accubate'
        });
        return;
      }

      // 4. CHECK FOR PHONE INPUT (react-tel-input)
      const telInput = container.querySelector('.react-tel-input input');
      if (telInput) {
        fields.push({
          label: mainLabel,
          selector_css: getSelector(telInput),
          tag_name: 'input',
          input_type: 'tel',
          required: true,
          validation: {
            required: true,
            minLength: null,
            maxLength: discoveredMaxLength || null,
            maxWords: discoveredMaxWords || null,
            pattern: null
          },
          platform: 'accubate'
        });
        return;
      }

      // 5. CHECK FOR SWITCHES (Declaration/Consent)
      const switchBtn = container.querySelector('button[role="switch"]');
      if (switchBtn) {
        fields.push({
          label: mainLabel,
          selector_css: getSelector(switchBtn),
          tag_name: 'button',
          input_type: 'checkbox',
          current_value: switchBtn.getAttribute('aria-checked') === 'true',
          validation: {
            required: false,
            minLength: null,
            maxLength: discoveredMaxLength || null,
            maxWords: discoveredMaxWords || null,
            pattern: null
          },
          platform: 'accubate'
        });
        return;
      }

      // 6. CHECK FOR QUILL / CONTENTEDITABLE RICH-TEXT EDITORS
      // Accubate uses Quill editor for long-text fields (Objective, Solution, Technology, Uniqueness, etc.)
      const quillEditor = container.querySelector('.ql-editor[contenteditable="true"]');
      if (quillEditor) {
        fields.push({
          label: mainLabel,
          selector_css: getSelector(container), // Use container selector for label-based lookup
          tag_name: 'div',
          input_type: 'richtext',
          required: container.querySelector('[class*="required"], [class*="error"]') !== null,
          validation: {
            required: container.querySelector('[class*="required"], [class*="error"]') !== null,
            minLength: null,
            maxLength: discoveredMaxLength || null,
            maxWords: discoveredMaxWords || null,
            pattern: null
          },
          platform: 'accubate'
        });
        return;
      }

      // 7. STANDARD INPUTS (Text, Email, Textarea, Date)
      const standardInput = container.querySelector('input:not([type="hidden"]), textarea, select');
      if (standardInput) {
        let type = standardInput.type || 'text';
        if (container.querySelector('.react-datepicker-wrapper')) type = 'date';

        fields.push({
          label: mainLabel,
          selector_id: standardInput.id,
          selector_css: getSelector(standardInput),
          tag_name: standardInput.tagName.toLowerCase(),
          input_type: type,
          placeholder: standardInput.placeholder || '',
          required: container.querySelector('[class*="required"], [class*="error"]') !== null,
          validation: {
            required: container.querySelector('[class*="required"], [class*="error"]') !== null,
            minLength: standardInput?.minLength > -1 ? standardInput.minLength : null,
            maxLength: standardInput?.maxLength > -1 ? standardInput.maxLength : (discoveredMaxLength || null),
            maxWords: discoveredMaxWords || null,
            pattern: standardInput?.pattern || null
          },
          platform: 'accubate'
        });
      }
    });

    return fields;
  }

  // ============ ZOHO FORMS EXTRACTOR ============
  // Works for any Zoho form (forms.zohopublic.in, forms.zoho.com, etc.)

  function getZohoLabelForControl(control, container) {
    if (!control) return '';
    const id = control.id;
    if (id) {
      const labelEl = document.querySelector(`label[for="${id}"]`);
      if (labelEl && labelEl.textContent && labelEl.textContent.trim()) {
        return cleanLabel(labelEl.textContent);
      }
    }
    const ariaLabel = control.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) return cleanLabel(ariaLabel);
    const placeholder = control.getAttribute('placeholder');
    if (placeholder && placeholder.trim()) return cleanLabel(placeholder);

    let el = container || control.parentElement;
    for (let d = 0; d < 8 && el; d++) {
      const labelCandidates = el.querySelectorAll('label, .zm-form-label, .form-label, [class*="label"], [class*="Label"], .field-label, .question-title, [role="heading"]');
      for (const cand of labelCandidates) {
        if (cand.contains && cand.contains(control)) continue;
        const text = cand.textContent && cand.textContent.trim();
        if (text && text.length < 500) return cleanLabel(text);
      }
      const prev = el.previousElementSibling;
      if (prev && !prev.querySelector('input, select, textarea')) {
        const text = prev.textContent && prev.textContent.trim();
        if (text && text.length < 300) return cleanLabel(text);
      }
      el = el.parentElement;
    }
    return '';
  }

  function extractZohoFormFields() {
    const fields = [];
    const seen = new Set();

    const containers = Array.from(document.querySelectorAll('.fieldWrapper'));

    containers.forEach((container, index) => {
      if (
        !container ||
        container.style.display === 'none' ||
        container.closest('[style*="display: none"]')
      ) return;

      const wrapperId = container.id || `zoho_field_${index}`;
      if (seen.has(wrapperId)) return;
      seen.add(wrapperId);

      /* ---------------- LABEL ---------------- */
      const labelEl =
        container.querySelector('.fieldLabelTxt') ||
        container.querySelector('.fieldlabel') ||
        container.querySelector('label');

      const label = (labelEl?.textContent || '')
        .replace(/\n+/g, ' ')
        .replace(/\*/g, '')
        .trim();

      if (!label) return;

      const fieldType = container.getAttribute('fldtype') || '';
      const isRequired =
        !!container.querySelector('em.important') ||
        container.getAttribute('mandatory') === 'true';

      const base = {
        label,
        selector_css: `#${wrapperId}`,
        required: isRequired,
        platform: 'zoho_form',
        is_question: true
      };

      /* =====================================================
         1️⃣ NAME FIELD (First / Last / Prefix)
      ===================================================== */
      if (fieldType === '7') {
        const inputs = container.querySelectorAll('input[type="text"]');
        Array.from(inputs).forEach(inp => {
          fields.push({
            ...base,
            label: `${base.label} - ${container.querySelector(`label[for="${inp.id}"]`)?.textContent || inp.getAttribute('elname') || 'name_part'}`,
            input_type: 'name',
            selector_css: `#${inp.id}`,
            value: inp.value || ''
          });
        });
        return;
      }

      /* =====================================================
         2️⃣ DROPDOWN (Native + Select2)
         - Map directly to the underlying <select> element
         - Important for fields like Gender (Dropdown2)
      ===================================================== */
      const select = container.querySelector('select');
      if (select || fieldType === '12') {
        const options = select
          ? Array.from(select.options)
            .filter(o => o.value && o.value !== '-Select-')
            .map(o => ({
              text: o.textContent.trim(),
              value: o.value,
              selected: o.selected
            }))
          : [];

        const selectSelector =
          select && select.id ? `#${select.id}` : base.selector_css;

        fields.push({
          ...base,
          selector_css: selectSelector,
          input_type: 'select',
          options,
          current_value: select?.value || ''
        });
        return;
      }

      /* =====================================================
         3️⃣ RADIO
      ===================================================== */
      if (fieldType === '13') {
        const radios = container.querySelectorAll('input[type="radio"]');
        fields.push({
          ...base,
          input_type: 'radio',
          options: Array.from(radios).map(r => ({
            text:
              container.querySelector(`label[for="${r.id}"]`)?.textContent ||
              r.value,
            value: r.value,
            selected: r.checked
          }))
        });
        return;
      }

      /* =====================================================
         4️⃣ CHECKBOX
      ===================================================== */
      if (fieldType === '14') {
        const checks = container.querySelectorAll('input[type="checkbox"]');
        fields.push({
          ...base,
          input_type: 'checkbox',
          options: Array.from(checks).map(c => ({
            text:
              container.querySelector(`label[for="${c.id}"]`)?.textContent ||
              c.value,
            value: c.value,
            selected: c.checked
          }))
        });
        return;
      }

      /* =====================================================
         5️⃣ ADDRESS (Multi-input)
      ===================================================== */
      /* =====================================================
   5️⃣ ADDRESS (Zoho – robust detection, NEW UI SAFE)
===================================================== */
      const addressRows = container.querySelectorAll(
        '.address_row_1, .address_row_2, .address_row_3, .address_row_4'
      );

      if (addressRows.length) {
        addressRows.forEach(row => {
          const inputs = row.querySelectorAll('input, select, textarea');

          inputs.forEach(inp => {
            if (!inp.id) return;

            // 🔍 Best label detection (Zoho-safe)
            const subLabel =
              row.querySelector('label')?.textContent ||
              inp.getAttribute('aria-label') ||
              inp.getAttribute('placeholder') ||
              inp.name ||
              inp.id;

            // 🔥 Correct value detection (handles Select2)
            let value = inp.value || '';
            if (!value && inp.tagName === 'SELECT') {
              const rendered = row.querySelector('.select2-selection__rendered');
              if (rendered) value = rendered.textContent.trim();
            }

            fields.push({
              ...base,
              label: `${base.label} - ${subLabel.replace('*', '').trim()}`,
              input_type: inp.tagName === 'SELECT' ? 'select' : 'address',
              selector_css: `#${inp.id}`,
              value
            });
          });
        });

        return;
      }


      /* =====================================================
         6️⃣ DATE
      ===================================================== */
      if (fieldType === '5' || container.querySelector('input.hasDatepicker')) {
        const dateInput =
          container.querySelector('input.hasDatepicker') ||
          container.querySelector('input[type="date"]');

        fields.push({
          ...base,
          input_type: 'date',
          selector_css: `#${dateInput?.id}`,
          value: dateInput?.value || ''
        });
        return;
      }

      /* =====================================================
         7️⃣ FILE UPLOAD
      ===================================================== */
      if (fieldType === '19' || fieldType === '32') {
        fields.push({
          ...base,
          input_type: 'file',
          info: 'File upload field (cannot be autofilled)'
        });
        return;
      }

      /* =====================================================
         8️⃣ MATRIX / GRID
      ===================================================== */
      if (fieldType === '30') {
        const rows = container.querySelectorAll('table tr th');
        fields.push({
          ...base,
          input_type: 'matrix',
          rows: Array.from(rows).map(r => r.textContent.trim())
        });
        return;
      }

      /* =====================================================
         9️⃣ SIGNATURE (Detect only)
      ===================================================== */
      if (container.querySelector('canvas')) {
        fields.push({
          ...base,
          input_type: 'signature',
          info: 'Signature field detected (canvas)'
        });
        return;
      }

      /* =====================================================
         🔟 TERMS & CONDITIONS
      ===================================================== */
      if (container.querySelector('input[type="checkbox"][name*="terms"]')) {
        fields.push({
          ...base,
          input_type: 'terms',
          selector_css: `#${container.querySelector('input').id}`
        });
        return;
      }

      /* =====================================================
         1️⃣1️⃣ STANDARD INPUTS
      ===================================================== */
      const input =
        container.querySelector('input:not([type="hidden"])') ||
        container.querySelector('textarea');

      if (input) {
        let type = input.type || 'text';
        if (type === 'tel') type = 'phone';
        if (type === 'email') type = 'email';
        if (input.tagName === 'TEXTAREA') type = 'textarea';

        fields.push({
          ...base,
          input_type: type,
          selector_css: `#${input.id}`,
          value: input.value || '',
          placeholder: input.placeholder || ''
        });
      }
    });

    return fields;
  }

  // ============ FILLOUT FORMS EXTRACTOR ============
  // Many Fillout embeds use fairly standard HTML inputs with labels.
  // We start from the generic extractor and simply tag the platform as "fillout"
  // so that the rest of the extension (mapping, analytics, UI) can recognize it.

  function extractFilloutForms() {
    const genericFields = extractGenericForms();

    return genericFields.map(f => ({
      ...f,
      platform: 'fillout'
    }));
  }


  // ============ GOOGLE FORMS EXTRACTOR ============

  function getGoogleFormsValidations() {
    const validations = {};
    try {
      // Find the script tag containing FB_PUBLIC_LOAD_DATA_
      const scripts = document.querySelectorAll('script');
      let targetScript = null;
      for (const script of scripts) {
        if (script.textContent && script.textContent.includes('FB_PUBLIC_LOAD_DATA_')) {
          targetScript = script.textContent;
          break;
        }
      }

      if (targetScript) {
        // Extract the JSON payload
        const match = targetScript.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*(.*?);/);
        if (match && match[1]) {
          const data = JSON.parse(match[1]);
          if (data && data[1] && data[1][1]) {
            data[1][1].forEach(item => {
              if (item[1] && item[4] && item[4][0] && item[4][0][4]) {
                const label = cleanLabel(item[1]);
                const rules = item[4][0][4];
                const vText = [];
                let maxLength = null;
                let minLength = null;
                let pattern = null;

                rules.forEach(r => {
                  // Common Google Forms validation codes:
                  // r[0] = 6, r[1] = 202 -> Max chars
                  if (r[0] === 6 && r[1] === 202 && r[2] && r[2][0]) {
                    vText.push(`Max ${r[2][0]} characters`);
                    maxLength = parseInt(r[2][0], 10);
                  }
                  // r[0] = 6, r[1] = 203 -> Min chars
                  if (r[0] === 6 && r[1] === 203 && r[2] && r[2][0]) {
                    vText.push(`Min ${r[2][0]} characters`);
                    minLength = parseInt(r[2][0], 10);
                  }
                  // r[0] = 2, r[1] = 102 -> Must be email
                  if (r[0] === 2 && r[1] === 102) {
                    vText.push(`Must be a valid email address`);
                    pattern = "^\\S+@\\S+\\.\\S+$";
                  }
                  // r[0] = 2, r[1] = 103 -> Must be URL
                  if (r[0] === 2 && r[1] === 103) {
                    vText.push(`Must be a valid URL`);
                    pattern = "^(https?:\\/\\/)";
                  }
                  // r[0] = 4, r[1] = 301 -> Contains
                  if (r[0] === 4 && r[1] === 301 && r[2] && r[2][0]) {
                    vText.push(`Must contain "${r[2][0]}"`);
                  }
                  // r[0] = 4, r[1] = 302 -> Doesn't contain
                  if (r[0] === 4 && r[1] === 302 && r[2] && r[2][0]) {
                    vText.push(`Must not contain "${r[2][0]}"`);
                  }
                  // r[0] = 1 -> Number rules (e.g. greater than, etc.)
                  if (r[0] === 1 && r[2] && r[2][0] !== undefined) {
                    if (r[1] === 1) vText.push(`Must be > ${r[2][0]}`);
                    if (r[1] === 2) vText.push(`Must be >= ${r[2][0]}`);
                    if (r[1] === 3) vText.push(`Must be < ${r[2][0]}`);
                    if (r[1] === 4) vText.push(`Must be <= ${r[2][0]}`);
                    if (r[1] === 5) vText.push(`Must be equal to ${r[2][0]}`);
                    if (r[1] === 6) vText.push(`Must not be equal to ${r[2][0]}`);
                    if (r[1] === 7 && r[2][1] !== undefined) vText.push(`Must be between ${r[2][0]} and ${r[2][1]}`);
                  }
                });

                if (vText.length > 0) {
                  validations[label.toLowerCase()] = {
                    text: vText.join(', '),
                    maxLength,
                    minLength,
                    pattern
                  };
                }
              }
            });
          }
        }
      }
    } catch (e) {
      console.warn('Form Analyzer: Error parsing Google Forms validations', e);
    }
    return validations;
  }

  function extractGoogleForms() {
    const fields = [];
    const hiddenValidations = getGoogleFormsValidations();

    // Include all Google Forms container selectors (newer layouts use .geS5n, .lrKTG etc.)
    const questionContainers = document.querySelectorAll('[role="listitem"], .Qr7Oae, .freebirdFormviewerComponentsQuestionBaseRoot, .geS5n, .m2, .lrKTG');

    questionContainers.forEach((container, index) => {
      if (!isVisible(container) || hasHiddenAncestor(container)) {
        return;
      }

      // Skip file upload sections in Google Forms
      if (container.querySelector('.freebirdFormviewerComponentsQuestionFileupload') ||
        container.querySelector('[data-file-upload]') ||
        container.querySelector('input[type="file"]') ||
        container.textContent?.toLowerCase().includes('upload file')) {
        return;
      }

      let label = '';
      let isReq = false;
      let fieldType = 'text';
      let options = [];

      const headingEl = container.querySelector('[role="heading"], .M7eMe, .freebirdFormviewerComponentsQuestionBaseTitle');
      if (headingEl) {
        label = cleanLabel(headingEl.textContent);
      }

      // Extract description/validation text (e.g. "Maximum 750 characters")
      const descEl = container.querySelector('.gubaDc, .fhgtKc, .freebirdFormviewerComponentsQuestionBaseDescription');
      if (descEl) {
        const description = cleanLabel(descEl.textContent);
        if (description) {
          label += (label ? ' - ' : '') + description;
        }
      }

      // Append hidden JSON validation rules if any exist for this label
      const baseLabelForMatch = (headingEl ? cleanLabel(headingEl.textContent) : '').toLowerCase();
      let hiddenRule = null;
      if (baseLabelForMatch && hiddenValidations[baseLabelForMatch]) {
        hiddenRule = hiddenValidations[baseLabelForMatch];
        label += (label ? ' - ' : '') + `(Validation Requirements: ${hiddenRule.text})`;
      }

      const requiredIndicator = container.querySelector('.vnumgf, [aria-label*="Required"]');
      isReq = !!requiredIndicator || container.querySelector('[required]') !== null;

      const textInput = container.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"]');
      const textArea = container.querySelector('textarea');
      const radioGroup = container.querySelectorAll('[role="radio"]');
      const checkboxGroup = container.querySelectorAll('[role="checkbox"]');
      const dropdown = container.querySelector('[role="listbox"]');
      const dateInput = container.querySelector('input[type="date"]');
      const timeInput = container.querySelector('input[type="time"]');
      const fileInput = container.querySelector('input[type="file"]');

      let inputElement = null;
      let selectorCSS = '';

      if (textInput) {
        inputElement = textInput;
        fieldType = textInput.type || 'text';
        selectorCSS = getSelector(textInput);
      } else if (textArea) {
        inputElement = textArea;
        fieldType = 'textarea';
        selectorCSS = getSelector(textArea);
      } else if (radioGroup.length > 0) {
        fieldType = 'radio';
        radioGroup.forEach(radio => {
          const radioLabel = radio.closest('label') || radio.querySelector('span');
          const optText = radioLabel ? cleanLabel(radioLabel.textContent) : '';
          if (optText) {
            options.push({
              text: optText,
              value: optText,
              selected: radio.getAttribute('aria-checked') === 'true'
            });
          }
        });
        selectorCSS = getSelector(radioGroup[0]);
      } else if (checkboxGroup.length > 0) {
        fieldType = 'checkbox';
        checkboxGroup.forEach(checkbox => {
          const checkLabel = checkbox.closest('label') || checkbox.querySelector('span');
          const optText = checkLabel ? cleanLabel(checkLabel.textContent) : '';
          if (optText) {
            options.push({
              text: optText,
              value: optText,
              selected: checkbox.getAttribute('aria-checked') === 'true'
            });
          }
        });
        selectorCSS = getSelector(checkboxGroup[0]);
      } else if (dropdown) {
        fieldType = 'select';
        const dropdownOptions = container.querySelectorAll('[role="option"]');
        dropdownOptions.forEach(opt => {
          const optText = cleanLabel(opt.textContent);
          if (optText && optText !== 'Choose') {
            options.push({
              text: optText,
              value: optText,
              selected: opt.getAttribute('aria-selected') === 'true'
            });
          }
        });
        selectorCSS = getSelector(dropdown);
      } else if (dateInput) {
        inputElement = dateInput;
        fieldType = 'date';
        selectorCSS = getSelector(dateInput);
      } else if (timeInput) {
        inputElement = timeInput;
        fieldType = 'time';
        selectorCSS = getSelector(timeInput);
      } else if (fileInput) {
        inputElement = fileInput;
        fieldType = 'file';
        selectorCSS = getSelector(fileInput);
      }

      if (!label) {
        label = `Field ${index + 1}`;
      }

      if (!inputElement && options.length === 0 && !selectorCSS) {
        return;
      }

      const fieldData = {
        label: label,
        selector_id: inputElement?.id || null,
        selector_name: inputElement?.name || null,
        selector_css: selectorCSS || getSelector(container),
        tag_name: inputElement?.tagName?.toLowerCase() || 'div',
        input_type: fieldType,
        options: options.length > 0 ? options : null,
        required: isReq,
        placeholder: inputElement?.placeholder || '',
        validation: {
          required: isReq,
          minLength: hiddenRule?.minLength !== null && hiddenRule?.minLength !== undefined ? hiddenRule.minLength : (inputElement?.minLength > -1 ? inputElement.minLength : null),
          maxLength: hiddenRule?.maxLength !== null && hiddenRule?.maxLength !== undefined ? hiddenRule.maxLength : (inputElement?.maxLength > -1 ? inputElement.maxLength : null),
          pattern: hiddenRule?.pattern || inputElement?.pattern || null
        },
        current_value: inputElement?.value || '',
        disabled: inputElement?.disabled || false,
        readonly: inputElement?.readOnly || false,
        class: inputElement?.className || container.className || null,
        autocomplete: inputElement?.autocomplete || null,
        platform: 'google-forms'
      };

      fields.push(fieldData);
    });

    return fields;
  }

  // ============ F6S FORMS EXTRACTOR ============

  function extractF6SForms() {
    const fields = extractGenericForms();

    fields.forEach(field => {
      field.platform = 'f6s';
      let container = null;

      if (field.selector_css) {
        try {
          const el = document.querySelector(field.selector_css);
          if (el) {
            container = el.closest('.application-field, .form-group, .field-container, .video-content, .component-group') || el.parentElement;
          }
        } catch (e) { }
      }

      if (container) {
        let descParts = [];

        // 1. Walk DOM to find free text (descriptions)
        const walkDom = (node) => {
          if (!node) return;
          const tag = node.nodeName ? node.nodeName.toLowerCase() : '';
          if (['input', 'textarea', 'select', 'label', 'button', 'script', 'style', 'noscript'].includes(tag)) return;
          if (node.nodeType === 1 && (node.classList.contains('input-counter') || node.classList.contains('textarea-counter') || (node.getAttribute('id') || '').startsWith('cs-field-length') || node.classList.contains('mandatory'))) return;

          if (node.nodeType === 3) {
            const txt = node.textContent.trim();
            // Ignore small noise, current label text, or numbers-only strings
            if (txt.length > 3 && (!field.label || (!field.label.includes(txt) && !txt.includes(field.label))) && !/^\\d+$/.test(txt)) {
              if (!descParts.includes(txt)) descParts.push(txt);
            }
          } else {
            for (let i = 0; i < node.childNodes.length; i++) {
              walkDom(node.childNodes[i]);
            }
          }
        };

        walkDom(container);

        // 2. Add placeholder if descriptive
        try {
          const el = document.querySelector(field.selector_css);
          if (el && el.placeholder && el.placeholder.trim().length > 0) {
            const p = el.placeholder.trim();
            if (!descParts.includes(p)) descParts.push(p);
          }
        } catch (e) { }

        if (descParts.length > 0) {
          const newDesc = descParts.filter(Boolean).join(' | ');
          if (!field.description) {
            field.description = newDesc;
          } else if (!field.description.includes(newDesc)) {
            field.description += ` | ${newDesc}`;
          }
        }

        // 3. Extract character limits (e.g. F6S uses <span class="input-counter">75</span>)
        const counterEl = container.querySelector('.input-counter, .textarea-counter, [id^="cs-field-length-count"]');
        if (counterEl && counterEl.textContent) {
          const limitTxt = counterEl.textContent.trim();
          const match = limitTxt.match(/(\\d+)\\s*$/);
          if (match && match[1]) {
            const limit = parseInt(match[1], 10);
            if (limit && limit > 0) {
              if (!field.validation) field.validation = {};
              field.validation.maxLength = limit;
              field.maxLength = limit;
            }
          }
        }
      }
    });

    return fields;
  }

  // ============ AIRTABLE FORMS EXTRACTOR ============

  function extractAirtableForms() {
    const fields = [];

    // Attempt to extract hidden Airtable schema from INITIAL_STATE script
    let airtableSchema = null;
    try {
      const scripts = document.querySelectorAll('script');
      for (const script of scripts) {
        if (script.textContent && script.textContent.includes('window.__initialState')) {
          const match = script.textContent.match(/window\.__initialState\s*=\s*(\{.*?\});/s);
          if (match && match[1]) {
            const state = JSON.parse(match[1]);
            // Find columns/fields defs
            if (state?.models?.application?.table?.columns) {
              airtableSchema = state.models.application.table.columns;
            }
          }
          break;
        }
      }
    } catch (e) {
      console.warn('Could not parse Airtable initial state for validation rules', e);
    }

    const fieldContainers = document.querySelectorAll('.sharedFormField, [id="pageCellLabelPair"], [data-testid="stackedLabel"]');

    fieldContainers.forEach((container, index) => {
      let label = '';
      let isReq = false;
      let fieldType = 'text';
      let options = [];
      let inputElement = null;
      let selectorCSS = '';
      let description = '';
      let minLength = null;
      let maxLength = null;

      // Label extraction (legacy + modern)
      const titleEl = container.querySelector('.title, label, [data-testid="page-element-label"], #pageCellLabelPair [id^="label-"]');
      if (titleEl) {
        label = cleanLabel(titleEl.textContent);
      }

      isReq = container.classList.contains('required') ||
        container.querySelector('.colors-foreground-accent-negative') !== null ||
        container.querySelector('[aria-required="true"]') !== null;

      // Help text / Description extraction
      let descTextEls = container.querySelectorAll('.description, [data-testid="invalid-field-messaging"], [data-testid="field-description"], [data-testid="page-element-description"], [data-testid="page-element-help-text"], .sharedFormFieldHelpText, .formFieldDescription');
      let descParts = [];
      descTextEls.forEach(el => {
        if (el && el.textContent) {
          descParts.push(el.textContent.trim());
        }
      });
      description = descParts.filter(Boolean).join(' | ');

      // If an input has aria-describedby, fetch that element globally (tooltips are often appended to body)
      const describedByInput = container.querySelector('[aria-describedby]');
      if (describedByInput) {
        const descId = describedByInput.getAttribute('aria-describedby');
        if (descId) {
          const descEl = document.getElementById(descId);
          if (descEl && descEl.textContent) {
            const dynamicDesc = descEl.textContent.trim();
            if (dynamicDesc && !description.includes(dynamicDesc)) {
              description = description ? `${description} | ${dynamicDesc}` : dynamicDesc;
            }
          }
        }
      }
      // Parse validation from description (e.g. "must be at least 10 characters")
      if (description) {
        // Broadened MAX matches: "at most X", "maximum X", "limit X", "Max X", "exceed X", "under X", "less than X"
        let maxMatch = description.match(/(?:at most|maximum(?: of)?|limit(?: to)?|max|exceed|under|less than|no more than)\s*(\d+)\s*(?:character|char)s?/i) ||
          description.match(/(\d+)\s*(?:character|char)s?\s*(?:maximum|max|limit)/i);
        if (maxMatch) maxLength = parseInt(maxMatch[1] || maxMatch[2], 10);

        // Broadened MIN matches: "at least X", "minimum X", "Min X", "more than X", "over X"
        let minMatch = description.match(/(?:at least|minimum(?: of)?|min|more than|over)\s*(\d+)\s*(?:character|char)s?/i) ||
          description.match(/(\d+)\s*(?:character|char)s?\s*(?:minimum|min|at least)/i);
        if (minMatch) minLength = parseInt(minMatch[1] || minMatch[2], 10);
      }

      // Advanced hidden state resolution using label text or internal IDs
      if (airtableSchema && label) {
        const schemaField = airtableSchema.find(col => col.name && col.name.trim().toLowerCase() === label.toLowerCase());
        if (schemaField && schemaField.typeOptions) {
          if (schemaField.typeOptions.validator) {
            if (schemaField.typeOptions.validator.maxLength !== undefined) maxLength = schemaField.typeOptions.validator.maxLength;
            if (schemaField.typeOptions.validator.minLength !== undefined) minLength = schemaField.typeOptions.validator.minLength;
          }
        }
      }

      // Hack: Try to extract from React Fiber Node attached to DOM
      try {
        const findFiber = (node) => {
          if (!node) return null;
          const key = Object.keys(node).find(key => key.startsWith('__reactFiber$'));
          return key ? node[key] : null;
        };

        // Traverse up the fiber tree to find a field definition
        let fiber = findFiber(container) || findFiber(container.firstChild);
        let depth = 0;
        while (fiber && depth < 20) {
          const props = fiber.memoizedProps;
          if (props && props.field && props.field.typeOptions) {
            const validator = props.field.typeOptions.validator || props.field.typeOptions;
            if (validator && validator.maxLength !== undefined && maxLength === null) maxLength = Number(validator.maxLength);
            if (validator && validator.minLength !== undefined && minLength === null) minLength = Number(validator.minLength);

            // Also grab any hidden description text
            if (props.field.description && !description.includes(props.field.description)) {
              description = description ? `${description} | ${props.field.description}` : props.field.description;
            }
            break;
          }
          fiber = fiber.return;
          depth++;
        }
      } catch (e) {
        console.warn('React Fiber extraction failed', e);
      }

      const textInput = container.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], textarea');
      const contentEditable = container.querySelector('[contenteditable="plaintext-only"], [contenteditable="true"]');
      const radioGroup = container.querySelectorAll('[role="radio"]');
      const checkboxGroup = container.querySelectorAll('[role="checkbox"]');
      const dropdown = container.querySelector('select, [role="listbox"], [role="combobox"]');
      const fileUpload = container.querySelector('[data-columntype="multipleAttachment"], input[type="file"], [data-tutorial-selector-id="pageCellLabelPairAttachments"]');
      const dateInput = container.querySelector('input[type="date"], [data-columntype="date"] input');

      if (textInput) {
        inputElement = textInput;
        fieldType = textInput.tagName.toLowerCase() === 'textarea' ? 'textarea' : (textInput.type || 'text');
        // Explicitly ignore 'pageCellLabelPair' ID for selector generation if it's on the textInput itself
        selectorCSS = (textInput.id && textInput.id !== 'pageCellLabelPair') ? `#${CSS.escape(textInput.id)}` : getSelector(textInput);
      } else if (contentEditable) {
        fieldType = 'textarea';

        let labelledBy = contentEditable.getAttribute('aria-labelledby');
        selectorCSS = labelledBy ? `[aria-labelledby="${labelledBy}"]` : getSelector(contentEditable);

        if (!label && labelledBy) {
          const labelEl = document.getElementById(labelledBy);
          if (labelEl) label = cleanLabel(labelEl.textContent);
        }

        inputElement = {
          id: contentEditable.id || null,
          name: null,
          value: contentEditable.textContent || '',
          disabled: contentEditable.getAttribute('aria-disabled') === 'true',
          readOnly: false,
          placeholder: '',
          className: contentEditable.className,
          minLength: minLength,
          maxLength: maxLength
        };
      } else if (radioGroup.length > 0) {
        fieldType = 'radio';
        radioGroup.forEach(radio => {
          const optText = cleanLabel(radio.textContent || radio.getAttribute('aria-label') || '');
          if (optText) {
            options.push({ text: optText, value: optText, selected: radio.getAttribute('aria-checked') === 'true' });
          }
        });
        selectorCSS = getSelector(radioGroup[0]);
      } else if (checkboxGroup.length > 0) {
        fieldType = 'checkbox';
        checkboxGroup.forEach(checkbox => {
          const optText = cleanLabel(checkbox.textContent || checkbox.getAttribute('aria-label') || '');
          if (optText) {
            options.push({ text: optText, value: optText, selected: checkbox.getAttribute('aria-checked') === 'true' });
          }
        });
        selectorCSS = getSelector(checkboxGroup[0]);
      } else if (dropdown) {
        fieldType = 'select';

        if (dropdown.tagName.toLowerCase() === 'select') {
          const dropdownOptions = dropdown.querySelectorAll('option');
          dropdownOptions.forEach(opt => {
            const optText = cleanLabel(opt.textContent);
            if (optText && optText !== 'Choose' && optText !== 'Select') {
              options.push({ text: optText, value: opt.value || optText, selected: opt.selected });
            }
          });
        }

        let labelledBy = dropdown.getAttribute('aria-labelledby');
        selectorCSS = dropdown.id ? `#${CSS.escape(dropdown.id)}` : (labelledBy ? `[aria-labelledby="${labelledBy}"]` : getSelector(dropdown));
        inputElement = dropdown;
      } else if (fileUpload) {
        fieldType = 'file';
        selectorCSS = getSelector(fileUpload);
        inputElement = { id: null, name: null, value: '', disabled: false, readOnly: false, placeholder: '', className: fileUpload.className };
        if (!label) label = 'File Upload';
      } else if (dateInput) {
        inputElement = dateInput;
        fieldType = 'date';
        selectorCSS = getSelector(dateInput);
      }

      if (!label) label = `Field ${index + 1}`;

      const fieldData = {
        label: label,
        selector_id: inputElement?.id || null,
        selector_name: inputElement?.name || null,
        selector_css: selectorCSS || getSelector(container),
        tag_name: inputElement?.tagName?.toLowerCase() || 'div',
        input_type: fieldType,
        description: description, // Explicitly pass the constraints to LLM
        options: options.length > 0 ? options : null,
        required: isReq,
        placeholder: inputElement?.placeholder || '',
        validation: {
          required: isReq,
          minLength: minLength !== null ? minLength : (inputElement?.minLength > -1 ? inputElement.minLength : null),
          maxLength: maxLength !== null ? maxLength : (inputElement?.maxLength > -1 ? inputElement.maxLength : null),
          pattern: inputElement?.pattern || null
        },
        current_value: inputElement?.value || inputElement?.textContent || '',
        disabled: inputElement?.disabled || false,
        readonly: inputElement?.readOnly || false,
        class: inputElement?.className || container.className || null,
        autocomplete: inputElement?.autocomplete || null,
        platform: 'airtable'
      };

      fields.push(fieldData);
    });

    return fields;
  }

  // ============ TALLY FORMS EXTRACTOR ============

  function getTallyLabel(block) {
    if (!block) return '';

    const labelSelectors = [
      '[data-block-type="QUESTION"]',
      '[data-block-type="TITLE"]',
      '.tally-block__label',
      '.tally-block__title',
      '.tally-block-title',
      'label',
      '[role="heading"]',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
    ];

    for (const selector of labelSelectors) {
      const el = block.querySelector(selector);
      if (el && el.textContent && el.textContent.trim()) {
        return cleanLabelKeepNumber(el.textContent);
      }
    }

    let prev = block.previousElementSibling;
    let depth = 0;
    while (prev && depth < 4) {
      const text = prev.textContent || '';
      const hasInput = prev.querySelector('input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"]');
      if (!hasInput && text.trim()) {
        return cleanLabelKeepNumber(text);
      }
      prev = prev.previousElementSibling;
      depth++;
    }

    return cleanLabelKeepNumber(block.textContent || '');
  }

  function findTallyGroupContainer(block, optionSelector) {
    let container = block;
    let parent = block.parentElement;
    let depth = 0;
    while (parent && depth < 6) {
      const optionCount = parent.querySelectorAll(optionSelector).length;
      if (optionCount > 1) {
        container = parent;
        break;
      }
      parent = parent.parentElement;
      depth++;
    }
    return container;
  }


  // function extractTallyForms() {
  //   const fields = [];
  //   const blocks = Array.from(document.querySelectorAll('.tally-block'));

  //   blocks.forEach((block, index) => {
  //     if (!isVisible(block) || hasHiddenAncestor(block)) return;

  //     const blockType = (block.getAttribute('data-block-type') || '').toUpperCase();

  //     const SUPPORTED_TYPES = [
  //       'INPUT_TEXT',
  //       'INPUT_EMAIL',
  //       'INPUT_PHONE_NUMBER',
  //       'CHECKBOX',
  //       'DROPDOWN',
  //       'INPUT_DATE' // ✅ DOB SUPPORT ADDED
  //     ];

  //     if (!SUPPORTED_TYPES.includes(blockType)) return;

  //     /* -------------------------------
  //        LABEL EXTRACTION (TITLE → INPUT)
  //     -------------------------------- */
  //     let label = '';
  //     let prev = block.previousElementSibling;

  //     while (
  //       prev &&
  //       prev.getAttribute &&
  //       prev.getAttribute('data-block-type') !== 'TITLE'
  //     ) {
  //       prev = prev.previousElementSibling;
  //     }

  //     if (prev) {
  //       label = cleanLabel(prev.textContent || '');
  //     } else {
  //       const inputFallback = block.querySelector('input, textarea');
  //       label = cleanLabel(inputFallback?.getAttribute('aria-label') || '');
  //     }

  //     if (!label) return;

  //     /* -------------------------------
  //        INPUT ELEMENT (REAL TARGET)
  //     -------------------------------- */
  //     const inputEl =
  //       block.querySelector('input') ||
  //       block.querySelector('textarea') ||
  //       block;

  //     /* -------------------------------
  //        INPUT TYPE MAP
  //     -------------------------------- */
  //     let type = 'text';
  //     if (blockType === 'CHECKBOX') type = 'checkbox';
  //     if (blockType === 'DROPDOWN') type = 'select';
  //     if (blockType === 'INPUT_DATE') type = 'date'; // ✅ DOB TYPE

  //     fields.push({
  //       label,
  //       selector_css: getSelector(inputEl), // ✅ IMPORTANT FIX
  //       tag_name: inputEl.tagName.toLowerCase(),
  //       input_type: type,
  //       platform: 'tally'
  //     });
  //   });

  //   return fields;
  // }



  function extractTallyForms() {
    const fields = [];
    const blocks = Array.from(document.querySelectorAll('.tally-block'));

    blocks.forEach((block, index) => {
      if (!isVisible(block) || hasHiddenAncestor(block)) return;

      const blockType = (block.getAttribute('data-block-type') || '').toUpperCase();

      if (
        blockType === 'INPUT_TEXT' ||
        blockType === 'CHECKBOX' ||
        blockType === 'DROPDOWN' ||
        blockType === 'INPUT_EMAIL' ||
        blockType === 'INPUT_PHONE_NUMBER' ||
        blockType === 'INPUT_DATE'          // ✅ DOB SUPPORT
      ) {
        let label = '';
        let prev = block.previousElementSibling;

        while (prev && prev.getAttribute && prev.getAttribute('data-block-type') !== 'TITLE') {
          prev = prev.previousElementSibling;
        }

        if (prev) {
          label = cleanLabel(prev.textContent || '');
        } else {
          const input = block.querySelector('input, textarea');
          label = cleanLabel((input && input.getAttribute('aria-label')) || '');
        }

        // ✅ EXTRA FIX FOR TALLY INPUT_DATE (DOB)
        if (!label && blockType === 'INPUT_DATE') {
          const titleBlock = block
            .closest('form')
            ?.querySelector(
              `[data-block-type="TITLE"][data-block-id="${block.getAttribute('data-block-id')}"]`
            ) || block.previousElementSibling;

          if (titleBlock) {
            label = cleanLabel(titleBlock.textContent || '');
          }
        }

        if (!label) return;

        let type = 'text';
        if (blockType === 'CHECKBOX') type = 'checkbox';
        if (blockType === 'DROPDOWN') type = 'select';
        if (blockType === 'INPUT_DATE') type = 'date';

        fields.push({
          label: label,
          selector_css: getSelector(block),
          tag_name: 'div',
          input_type: type,
          platform: 'tally'
        });
      }
    });

    return fields;
  }


  // ============ JOTFORM EXTRACTOR ============

  function getJotformLabel(container) {
    if (!container) return '';
    const labelSelectors = [
      '.form-label',
      '.form-label-top',
      '.form-label-left',
      '.form-label-right',
      'legend',
      '[role="heading"]',
      'label'
    ];
    for (const selector of labelSelectors) {
      const el = container.querySelector(selector);
      if (el && el.textContent && el.textContent.trim()) {
        return cleanLabelKeepNumber(el.textContent);
      }
    }
    return cleanLabelKeepNumber(container.textContent || '');
  }

  // function extractJotformForms() {
  //   const fields = [];
  //   const seen = new Set();

  //   const containers = Array.from(document.querySelectorAll('.form-line, li.form-line, .form-input-wide, .form-input'));
  //   containers.forEach((container, index) => {
  //     if (!container || !isVisible(container) || hasHiddenAncestor(container)) return;

  //     const label = getJotformLabel(container) || `Field ${index + 1}`;
  //     const dataType = (container.getAttribute('data-type') || '').toLowerCase();
  //     let inputType = 'text';
  //     let inputElement = null;
  //     let options = [];
  //     let selectorTarget = null;

  //     const textInput = container.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"]');
  //     const textArea = container.querySelector('textarea');
  //     const fileInput = container.querySelector('input[type="file"]');
  //     const selectEl = container.querySelector('select');
  //     const radioInputs = container.querySelectorAll('input[type="radio"]');
  //     const checkboxInputs = container.querySelectorAll('input[type="checkbox"]');

  //     if (dataType.includes('checkbox') || checkboxInputs.length > 0) {
  //       inputType = 'checkbox';
  //       selectorTarget = container;
  //       const optionEls = Array.from(container.querySelectorAll('.form-checkbox-item, input[type="checkbox"]'));
  //       options = optionEls.map(opt => {
  //         const input = opt.matches?.('input[type="checkbox"]') ? opt : opt.querySelector?.('input[type="checkbox"]');
  //         const labelEl = opt.querySelector?.('label') || (input ? container.querySelector(`label[for="${input.id}"]`) : null);
  //         const text = cleanLabel(labelEl?.textContent || input?.value || opt.textContent || '');
  //         return { text, value: input?.value || text, selected: input?.checked || false };
  //       }).filter(o => o.text);
  //     } else if (dataType.includes('radio') || radioInputs.length > 0) {
  //       inputType = 'radio';
  //       selectorTarget = container;
  //       const optionEls = Array.from(container.querySelectorAll('.form-radio-item, input[type="radio"]'));
  //       options = optionEls.map(opt => {
  //         const input = opt.matches?.('input[type="radio"]') ? opt : opt.querySelector?.('input[type="radio"]');
  //         const labelEl = opt.querySelector?.('label') || (input ? container.querySelector(`label[for="${input.id}"]`) : null);
  //         const text = cleanLabel(labelEl?.textContent || input?.value || opt.textContent || '');
  //         return { text, value: input?.value || text, selected: input?.checked || false };
  //       }).filter(o => o.text);
  //     } else if (dataType.includes('dropdown') || selectEl) {
  //       inputType = 'select';
  //       selectorTarget = selectEl || container;
  //       if (selectEl) {
  //         options = Array.from(selectEl.options).map(opt => ({
  //           text: opt.text,
  //           value: opt.value,
  //           selected: opt.selected,
  //           disabled: opt.disabled
  //         }));
  //       }
  //       inputElement = selectEl;
  //     } else if (dataType.includes('datetime') || dataType.includes('date')) {
  //       inputType = 'date';
  //       inputElement = container.querySelector('input[type="date"], select, input');
  //       selectorTarget = inputElement || container;
  //     } else if (fileInput) {
  //       inputType = 'file';
  //       inputElement = fileInput;
  //       selectorTarget = inputElement || container;
  //     } else if (textArea) {
  //       inputType = 'textarea';
  //       inputElement = textArea;
  //       selectorTarget = inputElement;
  //     } else if (textInput) {
  //       inputType = textInput.type || 'text';
  //       inputElement = textInput;
  //       selectorTarget = inputElement;
  //     } else {
  //       const anyInput = container.querySelector('input');
  //       if (anyInput) {
  //         inputType = anyInput.type || 'text';
  //         inputElement = anyInput;
  //         selectorTarget = anyInput;
  //       } else {
  //         return;
  //       }
  //     }

  //     const selectorCss = selectorTarget ? getSelector(selectorTarget) : '';
  //     if (selectorCss && seen.has(selectorCss)) return;
  //     if (selectorCss) seen.add(selectorCss);

  //     fields.push({
  //       label: cleanLabelKeepNumber(label),
  //       selector_id: inputElement?.id || null,
  //       selector_name: inputElement?.name || null,
  //       selector_css: selectorCss || getSelector(container),
  //       tag_name: inputElement?.tagName?.toLowerCase() || 'div',
  //       input_type: inputType,
  //       options: options.length > 0 ? options : null,
  //       required: isRequired(inputElement, label, container),
  //       placeholder: inputElement?.placeholder || '',
  //       validation: {
  //         required: isReq,
  //         minLength: inputElement?.minLength > -1 ? inputElement.minLength : null,
  //         maxLength: inputElement?.maxLength > -1 ? inputElement.maxLength : null,
  //         pattern: inputElement?.pattern || null
  //       },
  //       current_value: inputElement?.value || inputElement?.textContent || '',
  //       disabled: inputElement?.disabled || false,
  //       readonly: inputElement?.readOnly || false,
  //       class: inputElement?.className || container.className || null,
  //       autocomplete: inputElement?.autocomplete || null,
  //       platform: 'jotform'
  //     });
  //   });

  //   return fields;
  // }







  // ============ TYPEFORM EXTRACTOR ============

  function extractJotformForms() {
    const fields = [];
    const seen = new Set();

    const containers = Array.from(
      document.querySelectorAll('.form-line')
    );

    containers.forEach((container, index) => {
      if (!container || !isVisible(container) || hasHiddenAncestor(container)) return;

      const label = cleanLabelKeepNumber(
        getJotformLabel(container) || `Field ${index + 1}`
      );

      const selectorCss = getSelector(container);
      if (seen.has(selectorCss)) return;
      seen.add(selectorCss);

      /* =====================================================
         🔥 1. FULL NAME (First / Middle / Last)
      ===================================================== */
      const nameInputs = container.querySelectorAll(
        'input[name*="[first]"], input[name*="[middle]"], input[name*="[last]"]'
      );

      if (nameInputs.length >= 2) {
        const nameParts = Array.from(nameInputs).map(inp => {
          let part = 'unknown';
          if (inp.name.includes('[first]')) part = 'first';
          if (inp.name.includes('[middle]')) part = 'middle';
          if (inp.name.includes('[last]')) part = 'last';

          return {
            part,
            selector_css: getSelector(inp),
            value: inp.value || '',
            placeholder: inp.placeholder || '',
            is_option: true // 🔥 sub-field, not question
          };
        });

        fields.push({
          label,
          input_type: 'name',
          selector_css: selectorCss,
          options: nameParts,
          required: isRequired(nameInputs[0], label, container),
          is_question: true,
          platform: 'jotform'
        });

        return;
      }

      /* =====================================================
         🔥 2. CHECKBOX GROUP (Profession etc.)
      ===================================================== */
      const checkboxInputs = container.querySelectorAll('input[type="checkbox"]');
      if (checkboxInputs.length > 0) {
        const options = Array.from(checkboxInputs).map(input => {
          const labelEl =
            container.querySelector(`label[for="${input.id}"]`) ||
            input.closest('.form-checkbox-item')?.querySelector('label');

          return {
            text: cleanLabel(labelEl?.textContent || input.value || ''),
            value: input.value || '',
            selected: input.checked,
            is_option: true
          };
        }).filter(o => o.text);

        fields.push({
          label,
          input_type: 'checkbox',
          selector_css: selectorCss,
          options,
          required: isRequired(checkboxInputs[0], label, container),
          is_question: true,
          platform: 'jotform'
        });

        return;
      }

      /* =====================================================
         🔥 3. RADIO GROUP
      ===================================================== */
      const radioInputs = container.querySelectorAll('input[type="radio"]');
      if (radioInputs.length > 0) {
        const options = Array.from(radioInputs).map(input => {
          const labelEl =
            container.querySelector(`label[for="${input.id}"]`) ||
            input.closest('.form-radio-item')?.querySelector('label');

          return {
            text: cleanLabel(labelEl?.textContent || input.value || ''),
            value: input.value || '',
            selected: input.checked,
            is_option: true
          };
        }).filter(o => o.text);

        fields.push({
          label,
          input_type: 'radio',
          selector_css: selectorCss,
          options,
          required: isRequired(radioInputs[0], label, container),
          is_question: true,
          platform: 'jotform'
        });

        return;
      }

      /* =====================================================
         🔥 4. DROPDOWN
      ===================================================== */
      const selectEl = container.querySelector('select');
      if (selectEl) {
        const options = Array.from(selectEl.options).map(opt => ({
          text: cleanLabel(opt.text),
          value: opt.value,
          selected: opt.selected,
          is_option: true
        })).filter(o => o.text);

        fields.push({
          label,
          input_type: 'select',
          selector_css: getSelector(selectEl),
          options,
          required: isRequired(selectEl, label, container),
          is_question: true,
          platform: 'jotform'
        });

        return;
      }

      /* =====================================================
         🔥 5. FILE UPLOAD
      ===================================================== */
      const fileInput = container.querySelector('input[type="file"]');
      if (fileInput) {
        fields.push({
          label,
          input_type: 'file',
          selector_css: getSelector(fileInput),
          required: isRequired(fileInput, label, container),
          is_question: true,
          platform: 'jotform'
        });
        return;
      }

      /* =====================================================
         🔥 6. TEXT / EMAIL / NUMBER / DATE
      ===================================================== */
      const input = container.querySelector(
        'input[type="text"], input[type="email"], input[type="tel"], input[type="number"], input[type="date"], textarea'
      );

      if (input) {
        fields.push({
          label,
          input_type: input.tagName.toLowerCase() === 'textarea'
            ? 'textarea'
            : input.type,
          selector_css: getSelector(input),
          required: isRequired(input, label, container),
          placeholder: input.placeholder || '',
          value: input.value || '',
          is_question: true,
          platform: 'jotform'
        });
      }
    });

    return fields;
  }





  function cleanTypeformQuestionText(text) {
    let cleaned = cleanLabelKeepNumber(text);
    if (!cleaned) return '';

    // Prefer first line if helper text is on new line
    if (cleaned.includes('\n')) {
      cleaned = cleaned.split('\n')[0].trim();
    }

    const lower = cleaned.toLowerCase();
    const cutPoints = [
      lower.indexOf('please '),
      lower.indexOf('note:'),
      lower.indexOf('note '),
      lower.indexOf('if you ')
    ].filter(i => i > 0);

    if (cutPoints.length && cleaned.length > 40) {
      cleaned = cleaned.slice(0, Math.min(...cutPoints)).trim();
    }

    cleaned = cleaned.replace(/\s*[:\-–]\s*$/g, '').trim();
    return cleaned;
  }

  function getTypeformFocusedElement() {
    return document.querySelector('[data-qa-focused="true"]');
  }

  function getTypeformActiveContainer() {
    const focused = getTypeformFocusedElement();
    if (!focused) return null;
    const container = focused.closest(
      '[data-qa="question-wrapper"], [data-qa="question"], [data-qa*="question-wrapper"], [data-testid="question-container"], [data-testid*="question"], section[role="group"], [role="group"], .tf-question'
    );
    return container || focused;
  }

  function getTypeformLabel(container, options = {}) {
    if (!container) return '';
    const preferLegend = options.preferLegend === true;

    if (preferLegend) {
      const legend = container.querySelector('legend');
      if (legend && legend.textContent && legend.textContent.trim()) {
        return cleanTypeformQuestionText(legend.textContent);
      }
    }

    const labelSelectors = [
      '[data-qa="question-title"]',
      '[data-qa="question-header"]',
      '[data-qa*="question-title"]',
      '.tf-question__title',
      '.question-title',
      'legend',
      '[role="heading"]',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'label'
    ];
    for (const selector of labelSelectors) {
      const el = container.querySelector(selector);
      if (el && el.textContent && el.textContent.trim()) {
        return cleanTypeformQuestionText(el.textContent);
      }
    }
    return cleanTypeformQuestionText(container.textContent || '');
  }

  function getTypeformActiveSignature() {
    const container = getTypeformActiveContainer();
    if (!container) return null;
    const label = getTypeformLabel(container, { preferLegend: true });
    const qa = container.getAttribute('data-qa') || '';
    const testId = container.getAttribute('data-testid') || '';
    const content = cleanLabelKeepNumber(container.textContent || '').slice(0, 200);
    return `${label}||${qa}||${testId}||${content}`;
  }

  let typeformObserver = null;
  let typeformObserverTimer = null;
  let lastTypeformSignature = null;

  function setupTypeformObserver() {
    if (typeformObserver) return;
    if (!isTypeformLikePage()) return;
    if (detectPlatform() !== 'typeform') return;

    const target = document.body;
    if (!target) return;

    const handleChange = () => {
      if (typeformObserverTimer) {
        clearTimeout(typeformObserverTimer);
      }
      typeformObserverTimer = setTimeout(() => {
        const signature = getTypeformActiveSignature();
        if (!signature || signature === lastTypeformSignature) return;
        lastTypeformSignature = signature;
        const data = analyzeFormFields();
        chrome.runtime.sendMessage({
          action: 'formAnalyzed',
          data
        });
      }, 120);
    };

    typeformObserver = new MutationObserver(handleChange);
    typeformObserver.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-qa-focused', 'class', 'style', 'aria-hidden']
    });
    handleChange();
  }






  function extractTypeformForms() {
    const fields = [];
    const seen = new Set();

    const activeContainer = getTypeformActiveContainer();
    const containers = activeContainer ? [activeContainer] : Array.from(document.querySelectorAll(
      '[data-qa="question-wrapper"], [data-qa="question"], [data-qa*="question-wrapper"], [data-testid="question-container"], [data-testid*="question"]'
    ));

    containers.forEach((container, index) => {
      if (!container || !isVisible(container) || hasHiddenAncestor(container)) return;

      const label = getTypeformLabel(container, { preferLegend: !!activeContainer }) || `Field ${index + 1}`;
      let inputType = 'text';
      let inputElement = null;
      let options = [];
      let selectorTarget = null;

      const textInput = container.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"]');
      const textArea = container.querySelector('textarea');
      const dateInput = container.querySelector('input[type="date"]');
      const fileInput = container.querySelector('input[type="file"]');
      const selectEl = container.querySelector('select, [role="listbox"], [role="combobox"]');
      const radioInput = container.querySelector('input[type="radio"], [role="radio"]');
      const checkboxInput = container.querySelector('input[type="checkbox"], [role="checkbox"]');
      const contentEditable = container.querySelector('[contenteditable="true"], [contenteditable="plaintext-only"]');

      if (checkboxInput || container.querySelector('[role="checkbox"]')) {
        inputType = 'checkbox';
        selectorTarget = container;
        const optionEls = Array.from(container.querySelectorAll('[role="checkbox"], input[type="checkbox"], [data-qa*="choice"], button'));
        options = optionEls.filter(opt => !isTypeformActionButton(opt)).map(opt => {
          const labelText = cleanLabel(opt.textContent || opt.getAttribute('aria-label') || opt.value || '');
          return {
            text: labelText,
            value: opt.value || labelText,
            selected: opt.checked || opt.getAttribute('aria-checked') === 'true'
          };
        }).filter(o => o.text);
      } else if (radioInput || container.querySelector('[role="radio"]')) {
        inputType = 'radio';
        selectorTarget = container;
        const optionEls = Array.from(container.querySelectorAll('[role="radio"], input[type="radio"], [data-qa*="choice"], button'));
        options = optionEls.filter(opt => !isTypeformActionButton(opt)).map(opt => {
          const labelText = cleanLabel(opt.textContent || opt.getAttribute('aria-label') || opt.value || '');
          return {
            text: labelText,
            value: opt.value || labelText,
            selected: opt.checked || opt.getAttribute('aria-checked') === 'true'
          };
        }).filter(o => o.text);
      } else if (selectEl) {
        inputType = 'select';
        selectorTarget = selectEl;
        if (selectEl.tagName.toLowerCase() === 'select') {
          options = Array.from(selectEl.options).map(opt => ({
            text: opt.text,
            value: opt.value,
            selected: opt.selected,
            disabled: opt.disabled
          }));
        }
        inputElement = selectEl;
      } else if (dateInput || label.toLowerCase().includes('date')) {
        inputType = 'date';
        inputElement = dateInput || container.querySelector('input');
        selectorTarget = inputElement || container;
      } else if (fileInput) {
        inputType = 'file';
        inputElement = fileInput;
        selectorTarget = inputElement || container;
      } else if (textArea || contentEditable) {
        inputType = 'textarea';
        inputElement = textArea || contentEditable;
        selectorTarget = inputElement || container;
      } else if (textInput) {
        inputType = textInput.type || 'text';
        inputElement = textInput;
        selectorTarget = inputElement;
      } else {
        const anyInput = container.querySelector('input');
        if (anyInput) {
          inputType = anyInput.type || 'text';
          inputElement = anyInput;
          selectorTarget = anyInput;
        } else {
          return;
        }
      }

      const selectorCss = selectorTarget ? getSelector(selectorTarget) : '';
      if (selectorCss && seen.has(selectorCss)) return;
      if (selectorCss) seen.add(selectorCss);

      fields.push({
        label: cleanLabelKeepNumber(label),
        selector_id: inputElement?.id || null,
        selector_name: inputElement?.name || null,
        selector_css: selectorCss || getSelector(container),
        tag_name: inputElement?.tagName?.toLowerCase() || 'div',
        input_type: inputType,
        options: options.length > 0 ? options : null,
        required: isRequired(inputElement, label, container),
        placeholder: inputElement?.placeholder || '',
        validation: {
          required: isReq,
          minLength: inputElement?.minLength > -1 ? inputElement.minLength : null,
          maxLength: inputElement?.maxLength > -1 ? inputElement.maxLength : null,
          pattern: inputElement?.pattern || null
        },
        current_value: inputElement?.value || inputElement?.textContent || '',
        disabled: inputElement?.disabled || false,
        readonly: inputElement?.readOnly || false,
        class: inputElement?.className || container.className || null,
        autocomplete: inputElement?.autocomplete || null,
        platform: 'typeform'
      });
    });

    return fields;
  }

  // ============ TYPEFORM POST‑PROCESSING ============
  // Fix generic "Radio Group X" labels by replacing them with the actual
  // Typeform question text from the question container.

  function postProcessTypeformFields(fields) {
    try {
      if (!location.hostname.includes('typeform.com')) {
        return fields;
      }
    } catch (e) {
      return fields;
    }

    return fields.map(f => {
      if (!f || !f.label || !/^Radio Group\s*\d+/i.test(f.label)) {
        return f;
      }

      let el = null;
      if (f.selector_css && f.selector_css !== '#' && f.selector_css !== 'input' && f.selector_css !== 'select' && f.selector_css !== 'textarea') {
        try {
          el = document.querySelector(f.selector_css);
        } catch (e) {
          el = null;
        }
      }

      if (!el) {
        return f;
      }

      const container =
        el.closest('[data-qa="question-wrapper"], [data-qa="question"], [data-qa*="question-wrapper"], [data-testid="question-container"], [data-testid*="question"], section[role="group"], [role="group"], .tf-question') ||
        el.closest('section') ||
        el.closest('div');

      if (!container) {
        return f;
      }

      const label = getTypeformLabel(container);
      if (label && label.trim().length > 1) {
        return {
          ...f,
          label: cleanLabelKeepNumber(label)
        };
      }

      return f;
    });
  }

  // ============ GENERIC FORM EXTRACTOR ============

  function extractGenericForms() {
    const fields = [];
    const processedRadios = new Set();
    const processedCheckboxes = new Set();

    // Find all standard form elements
    const formElements = document.querySelectorAll('input, select, textarea');

    formElements.forEach((element, index) => {
      // Skip hidden, submit, and button inputs
      if (element.type === 'hidden' || element.type === 'submit' || element.type === 'button' || element.type === 'reset') {
        return;
      }

      // Skip elements that are not visible
      if (!isVisible(element)) {
        return;
      }

      // Skip search inputs in header/nav
      if (element.type === 'search' && element.closest('nav, header')) {
        return;
      }

      // For radio buttons, group them by name OR by parent container (for forms like Accubate)
      if (element.type === 'radio') {
        // First try to group by name
        let radioGroup = [];
        let radioGroupKey = '';

        if (element.name && document.querySelectorAll(`input[type="radio"][name="${element.name}"]`).length > 1) {
          // Standard grouping by name (multiple radios share same name)
          radioGroupKey = element.name;
          radioGroup = Array.from(document.querySelectorAll(`input[type="radio"][name="${element.name}"]`));
        } else {
          // Fallback: Group by parent container (for Accubate-style forms where each radio has unique name)
          // Find the common container that holds all radio options
          let container = element.parentElement;
          let depth = 0;
          while (container && depth < 5) {
            const radiosInContainer = container.querySelectorAll('input[type="radio"]');
            if (radiosInContainer.length > 1) {
              radioGroup = Array.from(radiosInContainer);
              // Use container's unique identifier or first radio's ID as key
              radioGroupKey = container.getAttribute('data-field-id') ||
                radiosInContainer[0].id ||
                `container_${index}_${radiosInContainer.length}`;
              break;
            }
            container = container.parentElement;
            depth++;
          }
        }

        if (!radioGroupKey || processedRadios.has(radioGroupKey)) {
          return;
        }
        processedRadios.add(radioGroupKey);

        const radioOptions = [];
        let selectedValue = '';

        radioGroup.forEach(radio => {
          // Get the option label from multiple possible locations
          let optionText = '';

          // Method 1: Next sibling (label or div)
          const nextSib = radio.nextElementSibling;
          if (nextSib) {
            if (nextSib.tagName === 'LABEL') {
              optionText = cleanLabel(nextSib.textContent);
            } else if (nextSib.tagName === 'DIV' || nextSib.tagName === 'SPAN') {
              optionText = cleanLabel(nextSib.textContent);
            }
          }

          // Method 2: Parent label
          if (!optionText) {
            const parentLabel = radio.closest('label');
            if (parentLabel) {
              const clone = parentLabel.cloneNode(true);
              clone.querySelectorAll('input').forEach(i => i.remove());
              optionText = cleanLabel(clone.textContent);
            }
          }

          // Method 3: ID attribute (e.g., "1629006523831_Male_0" -> "Male")
          if (!optionText && radio.id) {
            const idParts = radio.id.split('_');
            if (idParts.length >= 2) {
              optionText = idParts[idParts.length - 2]; // Second to last part is usually the label
            }
          }

          // Method 4: Value attribute
          if (!optionText) {
            optionText = radio.value || 'Option';
          }

          radioOptions.push({
            text: optionText,
            value: radio.value || optionText.toLowerCase(),
            selected: radio.checked
          });

          if (radio.checked) {
            selectedValue = radio.value || optionText;
          }
        });

        // Find the GROUP label (parent label, not option labels)
        let groupLabel = findRadioGroupLabel(element);
        if (!groupLabel || /^\d+$/.test(groupLabel) || /^0\.\d+$/.test(groupLabel)) {
          // Try to find label from parent container
          groupLabel = findLabel(element);
        }
        if (!groupLabel) {
          groupLabel = 'Radio Group ' + index;
        }

        // Get the container for required check
        const fieldContainer = element.closest('.form-group, .field, [class*="question"], .col-md-12, .mb-8');

        // Build a selector that works for both standard and Accubate-style radios
        let selectorCss = '';
        if (radioGroup.length > 0 && radioGroup[0].id) {
          // Use first radio's ID prefix to find all radios in this group
          const firstId = radioGroup[0].id;
          const idPrefix = firstId.split('_')[0]; // e.g., "1629006523831" from "1629006523831_Male_0"
          selectorCss = `input[type="radio"][id^="${idPrefix}_"]`;
        } else if (element.name && document.querySelectorAll(`input[type="radio"][name="${element.name}"]`).length > 1) {
          selectorCss = `input[type="radio"][name="${element.name}"]`;
        } else {
          selectorCss = getSelector(element);
        }

        fields.push({
          label: cleanLabelKeepNumber(groupLabel),
          selector_id: radioGroup[0]?.id || null,
          selector_name: element.name,
          selector_css: selectorCss,
          tag_name: 'radio-group',
          input_type: 'radio',
          options: radioOptions,
          required: isRequired(element, groupLabel, fieldContainer),
          placeholder: '',
          description: fieldContainer ? Array.from(fieldContainer.querySelectorAll('.text-muted, .help-block, .description, [class*="help"], [class*="desc"]')).map(el => el.textContent.trim()).filter(Boolean).join(' | ') : '',
          validation: { required: false, minLength: null, maxLength: null, pattern: null },
          current_value: selectedValue,
          disabled: element.disabled,
          readonly: false,
          class: element.className || null,
          autocomplete: null
        });
        return;
      }

      // ──────────────────────────────────────────────
      // CHECKBOX CHECK - MUST GROUP MULTIPLE OPTIONS
      // ──────────────────────────────────────────────
      if (element.type === 'checkbox') {
        let checkboxGroup = [];
        let checkboxGroupKey = '';
        
        // Group by name if exact name matches
        if (element.name && document.querySelectorAll(`input[type="checkbox"][name="${element.name}"]`).length > 1) {
            checkboxGroupKey = element.name;
            checkboxGroup = Array.from(document.querySelectorAll(`input[type="checkbox"][name="${element.name}"]`));
        } else {
            // Group by common container (.MuiFormGroup, fieldset, .form-group)
            let container = element.parentElement;
            let depth = 0;
            while (container && depth < 5) {
                const checkboxesInContainer = container.querySelectorAll('input[type="checkbox"]');
                if (checkboxesInContainer.length > 1 && 
                    (container.classList.contains('MuiFormGroup-root') || 
                     container.tagName === 'FIELDSET' || 
                     container.classList.contains('form-group') || 
                     container.classList.contains('checkbox-group'))) {
                    checkboxGroup = Array.from(checkboxesInContainer);
                    checkboxGroupKey = container.id || `checkbox_container_${index}`;
                    break;
                }
                container = container.parentElement;
                depth++;
            }
        }

        if (checkboxGroup.length > 1) {
             if (processedCheckboxes.has(checkboxGroupKey)) return;
             processedCheckboxes.add(checkboxGroupKey);

             const checkboxOptions = [];
             let selectedValues = [];

             checkboxGroup.forEach(cb => {
                 let optionText = '';
                 const nextSib = cb.nextElementSibling;
                 if (nextSib && (nextSib.tagName === 'LABEL' || nextSib.tagName === 'DIV' || nextSib.tagName === 'SPAN' || nextSib.classList.contains('MuiFormControlLabel-label'))) {
                     optionText = cleanLabel(nextSib.textContent);
                 }
                 if (!optionText) {
                     const parentLabel = cb.closest('label');
                     if (parentLabel) {
                         const clone = parentLabel.cloneNode(true);
                         clone.querySelectorAll('input').forEach(i => i.remove());
                         optionText = cleanLabel(clone.textContent);
                     }
                 }
                 if (!optionText) optionText = cb.value || 'Option';

                 checkboxOptions.push({
                     text: optionText,
                     value: cb.value || optionText.toLowerCase(),
                     selected: cb.checked
                 });

                 if (cb.checked) selectedValues.push(cb.value || optionText);
             });

             let groupLabel = findRadioGroupLabel(element) || findLabel(element) || 'Checkbox Group ' + index;
             const fieldContainer = element.closest('.form-group, .field, [class*="question"], .col-md-12, .mb-8, .MuiFormControl-root');

             let selectorCss = '';
             if (element.name && document.querySelectorAll(`input[type="checkbox"][name="${element.name}"]`).length > 1) {
                selectorCss = `input[type="checkbox"][name="${element.name}"]`;
             } else if (checkboxGroup.length > 0 && checkboxGroup[0].id) {
                const firstId = checkboxGroup[0].id;
                const idPrefix = firstId.split('_')[0];
                selectorCss = `input[type="checkbox"][id^="${idPrefix}_"]`;
             } else {
                selectorCss = getSelector(element);
             }

             fields.push({
                label: cleanLabelKeepNumber(groupLabel),
                selector_id: checkboxGroup[0]?.id || null,
                selector_name: element.name,
                selector_css: selectorCss,
                tag_name: 'checkbox-group',
                input_type: 'checkbox',
                options: checkboxOptions,
                required: isRequired(element, groupLabel, fieldContainer),
                placeholder: '',
                description: fieldContainer ? Array.from(fieldContainer.querySelectorAll('.text-muted, .help-block, .description, [class*="help"], [class*="desc"], .MuiFormHelperText-root')).map(el => el.textContent.trim()).filter(Boolean).join(' | ') : '',
                validation: { required: false, minLength: null, maxLength: null, pattern: null },
                current_value: selectedValues.join(', '),
                disabled: element.disabled,
                readonly: false,
                class: element.className || null,
                autocomplete: null
             });
             return;
        }
      }
      let label = findLabel(element);
      if (!label) {
        label = `Field ${index + 1}`;
      }

      // Get tag and input type
      const tagName = element.tagName.toLowerCase();
      let inputType = tagName;
      if (tagName === 'input') {
        inputType = element.type || 'text';
      }

      // Extract options for select
      let options = [];
      if (tagName === 'select') {
        Array.from(element.options).forEach(opt => {
          options.push({
            text: opt.text,
            value: opt.value,
            selected: opt.selected,
            disabled: opt.disabled
          });
        });
      }
      // Get container for required check
      const container = element.closest('.form-group, .field, [class*="question"], .col-md-12, .form-field, .MuiFormControl-root');

      let description = '';
      if (container) {
        const descEls = container.querySelectorAll('.text-muted, .help-block, .description, [class*="description"], [data-testid="invalid-field-messaging"], [id$="-help"], p.help-text, span.help-text, .MuiFormHelperText-root');
        description = Array.from(descEls).map(el => el.textContent.trim()).filter(Boolean).join(' | ');
      }
      const describedByInput = element.getAttribute('aria-describedby');
      if (describedByInput) {
        const descEl = document.getElementById(describedByInput);
        if (descEl && descEl.textContent) {
          const dynamicDesc = descEl.textContent.trim();
          if (dynamicDesc && (!description || !description.includes(dynamicDesc))) {
            description = description ? `${description} | ${dynamicDesc}` : dynamicDesc;
          }
        }
      }

      // Extract overarching group context (e.g., Techstars/MUI parent groupings)
      let parentGroup = container ? container.parentElement?.closest('fieldset, .MuiFormControl-root, .MuiFormGroup-root, .form-group') : element.closest('fieldset, .MuiFormGroup-root');
      if (parentGroup && parentGroup !== container) {
        const groupTitleEl = parentGroup.querySelector(':scope > legend, :scope > .MuiFormLabel-root, :scope > .group-label, :scope > label, legend');
        if (groupTitleEl && groupTitleEl.textContent) {
          const cleanedGroupTitle = cleanLabelKeepNumber(groupTitleEl.textContent);
          if (cleanedGroupTitle && label && !label.includes(cleanedGroupTitle) && !cleanedGroupTitle.includes(label)) {
            label = `${cleanedGroupTitle} - ${label}`;
          } else if (cleanedGroupTitle && !label) {
            label = cleanedGroupTitle;
          }
        }
        const groupDescEls = parentGroup.querySelectorAll(':scope > .MuiFormHelperText-root, :scope > .text-muted, :scope > .help-block, :scope > .description');
        const groupDesc = Array.from(groupDescEls).map(el => el.textContent.trim()).filter(Boolean).join(' | ');
        if (groupDesc && (!description || !description.includes(groupDesc))) {
          description = description ? `${groupDesc} | ${description}` : groupDesc;
        }
      }

      // Extract constraints
      const validation = {
        required: isRequired(element, label, container),
        minLength: element.minLength >= 0 ? element.minLength : null,
        maxLength: element.maxLength >= 0 ? element.maxLength : null,
        pattern: element.pattern || null
      };

      // MUI pattern: maxlength is often on the parent container <div>, not on <textarea>
      if (validation.maxLength === null || validation.maxLength <= 0) {
        const muiContainer = element.closest('[maxlength], [data-maxlength]');
        if (muiContainer) {
          const raw = muiContainer.getAttribute('maxlength') || muiContainer.getAttribute('data-maxlength');
          const parsed = raw ? parseInt(raw, 10) : NaN;
          if (!isNaN(parsed) && parsed > 0) validation.maxLength = parsed;
        }
      }

      // Parse counter text (e.g. "0 / 400" or "127 / 400") visible on MUI textareas
      if (validation.maxLength === null || validation.maxLength <= 0) {
        const counterCandidate = container || element.parentElement;
        if (counterCandidate) {
          const numericText = counterCandidate.textContent || '';
          const counterMatch = numericText.match(/\b(\d+)\s*\/\s*(\d+)\b/);
          if (counterMatch) {
            const maxFromCounter = parseInt(counterMatch[2], 10);
            if (maxFromCounter > 0) validation.maxLength = maxFromCounter;
          }
        }
      }

      if (description) {
        // Strip "X / N" counter from description (just noise, we already have maxLength)
        description = description.replace(/\d+\s*\/\s*\d+/g, '').replace(/\s*\|\s*$/g, '').trim();

        let maxMatch = description.match(/(?:at most|maximum(?: of)?|limit(?: to)?|max|exceed|under|less than|no more than)\s*(\d+)\s*(?:character|char|word)s?/i) ||
          description.match(/(\d+)\s*(?:character|char|word)s?\s*(?:maximum|max|limit)/i);
        if (maxMatch && validation.maxLength === null) validation.maxLength = parseInt(maxMatch[1] || maxMatch[2], 10);

        let minMatch = description.match(/(?:at least|minimum(?: of)?|min|more than|over)\s*(\d+)\s*(?:character|char|word)s?/i) ||
          description.match(/(\d+)\s*(?:character|char|word)s?\s*(?:minimum|min|at least)/i);
        if (minMatch && validation.minLength === null) validation.minLength = parseInt(minMatch[1] || minMatch[2], 10);
      }

      // Get current value
      let currentValue = '';
      if (tagName === 'select') {
        currentValue = element.value;
      } else if (inputType === 'checkbox') {
        currentValue = element.checked;
      } else if (inputType === 'file') {
        currentValue = element.files?.length > 0 ? `${element.files.length} file(s)` : '';
      } else {
        currentValue = element.value;
      }

      fields.push({
        label: cleanLabelKeepNumber(label),
        selector_id: element.id || null,
        selector_name: element.name || null,
        selector_css: getSelector(element),
        tag_name: tagName,
        input_type: inputType,
        options: options.length > 0 ? options : null,
        required: validation.required,
        placeholder: element.placeholder || '',
        description: description,
        validation: validation,
        current_value: currentValue,
        disabled: element.disabled,
        readonly: element.readOnly || element.hasAttribute('readonly'),
        class: element.className || null,
        autocomplete: element.autocomplete || null
      });
    });

    // Extract custom components
    extractCustomComponents(fields);

    // Extract custom div-based radio buttons (like Y Combinator)
    extractCustomRadioButtons(fields);

    // Extract file upload/drag-drop zones
    extractFileUploadZones(fields);

    return fields;
  }



  /* ===============================
     FORMAT METADATA
  ================================ */

  function formatMetadataField(f) {
    let type = f.type || "text";
    let options = [];

    if (f.properties?.choices) {
      options = f.properties.choices.map(c => c.label);
    }

    if (type === "multiple_choice") {
      type = f.properties?.allow_multiple_selection ? "checkbox" : "radio";
    }

    if (type === "short_text") type = "text";
    if (type === "long_text") type = "textarea";

    return {
      id: f.id,
      ref: f.ref,
      label: f.title,
      input_type: type,
      required: f.validations?.required || false,
      options: options.length ? options : null
    };
  }

  // ============ FIND RADIO GROUP LABEL ============

  function findRadioGroupLabel(radioElement) {
    // Strategy: Look for a label ABOVE the radio buttons, not next to them

    // Method 1: Check for label with 'for' attribute pointing to a container
    const container = radioElement.closest('.form-group, .field, [class*="question"], .col-md-12, .q, .mb-8, [class*="radio"]');

    if (container) {
      // Look for label that's a direct child or nearby, but NOT inside radio options
      const labels = container.querySelectorAll('label, .form-label, .label, .title');
      for (const lbl of labels) {
        // Skip if this label is inside a form-check (it's an option label)
        if (lbl.closest('.form-check, .radio-option, .choice-item')) {
          continue;
        }
        // Skip if this label contains a radio input (it's wrapping an option)
        if (lbl.querySelector('input[type="radio"]')) {
          continue;
        }
        // Skip if this label is next to a radio input
        const prevSibling = lbl.previousElementSibling;
        if (prevSibling && prevSibling.type === 'radio') {
          continue;
        }

        const text = cleanLabel(lbl.textContent);
        if (text && text.length > 1) {
          return text;
        }
      }

      // Method 2: Look for a span with the question text
      const questionSpan = container.querySelector(':scope > label > span, :scope > span');
      if (questionSpan) {
        const text = cleanLabel(questionSpan.textContent);
        if (text && text.length > 1) {
          return text;
        }
      }
    }

    // Method 3: Look in parent hierarchy
    let parent = radioElement.parentElement;
    let depth = 0;
    while (parent && depth < 6) {
      // Find label that's not an option label
      const label = parent.querySelector(':scope > label:not(.form-check-label), :scope > .form-label, :scope > .label');
      if (label) {
        // Make sure it doesn't contain a radio
        if (!label.querySelector('input[type="radio"]')) {
          const text = cleanLabel(label.textContent);
          if (text && text.length > 1) {
            return text;
          }
        }
      }
      parent = parent.parentElement;
      depth++;
    }

    return null;
  }

  // ============ FIND LABEL HELPER ============

  function findLabel(element) {
    let label = '';

    // Method 1: Label with 'for' attribute
    if (element.id) {
      const labelEl = document.querySelector(`label[for="${element.id}"]`);
      if (labelEl) {
        label = labelEl.textContent;
      }
    }

    // Method 2: Input inside label
    if (!label) {
      const parentLabel = element.closest('label');
      if (parentLabel) {
        const clone = parentLabel.cloneNode(true);
        const inputs = clone.querySelectorAll('input, select, textarea');
        inputs.forEach(inp => inp.remove());
        label = clone.textContent;
      }
    }

    // Method 3: aria-labelledby
    if (!label && element.getAttribute('aria-labelledby')) {
      const labelIds = element.getAttribute('aria-labelledby').split(' ');
      const labelTexts = labelIds.map(id => document.getElementById(id)?.textContent).filter(Boolean);
      label = labelTexts.join(' ');
    }

    // Method 4: aria-label
    if (!label && element.getAttribute('aria-label')) {
      label = element.getAttribute('aria-label');
    }

    // Method 5: Look in parent hierarchy
    if (!label) {
      let parent = element.parentElement;
      let depth = 0;
      while (parent && depth < 6) {
        const nearbyLabel = parent.querySelector(':scope > .form-label, :scope > .label, :scope > label, :scope > .title, :scope > .field-label');
        if (nearbyLabel && !nearbyLabel.contains(element)) {
          const labelText = nearbyLabel.textContent;
          if (labelText && !['select', 'enter', 'choose'].includes(labelText.toLowerCase().trim())) {
            label = labelText;
            break;
          }
        }
        parent = parent.parentElement;
        depth++;
      }
    }

    // Method 6: Preceding sibling
    if (!label) {
      let sibling = element.previousElementSibling;
      let count = 0;
      while (sibling && count < 3) {
        if (sibling.tagName === 'LABEL' ||
          sibling.classList.contains('form-label') ||
          sibling.classList.contains('label')) {
          label = sibling.textContent;
          break;
        }
        sibling = sibling.previousElementSibling;
        count++;
      }
    }

    // Method 7: Placeholder
    if (!label && element.placeholder && !element.placeholder.match(/^(e\.g\.|enter|select|choose|type)/i)) {
      label = element.placeholder;
    }

    // Method 8: Accubate/Custom form structure (numbered labels in sibling div)
    // Structure: <div><div><div>1</div><div>Label Text</div></div><input></div>
    if (!label) {
      let container = element.parentElement;
      let depth = 0;
      while (container && depth < 5) {
        // Look for a sibling div that contains the label text
        const siblingDivs = container.querySelectorAll(':scope > div');
        for (const sibDiv of siblingDivs) {
          if (sibDiv.contains(element)) continue; // Skip if it contains the input

          // Get all text from nested divs, filtering out just numbers (badge)
          const allText = sibDiv.textContent?.trim() || '';
          const textParts = [];

          // Check nested divs for actual label text
          const innerDivs = sibDiv.querySelectorAll('div, span');
          for (const inner of innerDivs) {
            const text = inner.textContent?.trim();
            // Skip if it's just a single/double digit number (badge)
            if (text && !/^\d{1,2}$/.test(text) && text !== '*') {
              textParts.push(text);
            }
          }

          // Use the longest non-number text as label
          const labelCandidate = textParts.sort((a, b) => b.length - a.length)[0];
          if (labelCandidate && labelCandidate.length > 2) {
            label = labelCandidate.replace(/\s*\*\s*$/, '').trim(); // Remove trailing asterisk
            break;
          }
        }
        if (label) break;
        container = container.parentElement;
        depth++;
      }
    }

    // Method 9: Name attribute (fallback)
    if (!label && element.name) {
      // Skip random/timestamp names like "1629006439038" or "0.8546303570301907"
      if (!/^\d+$/.test(element.name) && !/^0\.\d+$/.test(element.name)) {
        label = element.name.replace(/[-_\[\]]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      }
    }

    return label;
  }

  // ============ EXTRACT CUSTOM RADIO BUTTONS ============

  function extractCustomRadioButtons(fields) {
    // Find div-based radio groups (like Y Combinator uses)
    // Pattern: Container with label, then divs with circular elements for Yes/No

    // Look for containers that have a label and circular div elements
    const potentialRadioContainers = document.querySelectorAll('.q, [class*="question"], .field-group, .form-field');

    potentialRadioContainers.forEach((container, index) => {
      // Check if we already captured this
      const existingField = fields.find(f => {
        if (!f.selector_css) return false;
        try {
          const el = document.querySelector(f.selector_css);
          return el && container.contains(el);
        } catch {
          return false;
        }
      });
      if (existingField) return;

      // Look for label
      const labelEl = container.querySelector(':scope > label, :scope > .label');
      if (!labelEl) return;

      const label = cleanLabel(labelEl.textContent);
      if (!label) return;

      // Look for custom radio options (divs with circular styling)
      const optionContainers = container.querySelectorAll('.flex-row.items-center.gap-3, [class*="option"], [class*="choice"]');
      if (optionContainers.length === 0) return;

      // Check if these contain actual native inputs - if so, skip (already handled)
      if (container.querySelector('input[type="radio"], input[type="checkbox"]')) {
        return;
      }

      const options = [];
      optionContainers.forEach(optContainer => {
        // Look for the circular indicator and label
        const circle = optContainer.querySelector('.rounded-full, [class*="circle"], [class*="radio-dot"]');
        const optLabel = optContainer.querySelector('label, span');

        if (optLabel) {
          const optText = cleanLabel(optLabel.textContent);
          if (optText) {
            const isSelected = circle?.classList.contains('bg-black') ||
              circle?.classList.contains('selected') ||
              optContainer.classList.contains('selected') ||
              optContainer.getAttribute('aria-checked') === 'true';
            options.push({
              text: optText,
              value: optText,
              selected: isSelected
            });
          }
        }
      });

      if (options.length === 0) return;

      fields.push({
        label: label,
        selector_id: container.id || null,
        selector_name: null,
        selector_css: getSelector(container),
        tag_name: 'div',
        input_type: 'radio',
        options: options,
        required: label.includes('*') || container.querySelector('[class*="required"]') !== null,
        placeholder: '',
        validation: { required: false, minLength: null, maxLength: null, pattern: null },
        current_value: options.find(o => o.selected)?.value || '',
        disabled: false,
        readonly: false,
        class: container.className || null,
        autocomplete: null,
        is_custom_component: true
      });
    });
  }

  // ============ EXTRACT FILE UPLOAD ZONES ============

  function extractFileUploadZones(fields) {
    // Find drag-drop file upload areas that aren't standard file inputs
    const uploadZones = document.querySelectorAll('[class*="drop"], [class*="upload"], [class*="file-zone"]');

    uploadZones.forEach((zone, index) => {
      // Skip if already captured or contains a file input we've processed
      const existingField = fields.find(f => {
        if (!f.selector_css) return false;
        try {
          const el = document.querySelector(f.selector_css);
          return el && (zone.contains(el) || el.contains(zone));
        } catch {
          return false;
        }
      });
      if (existingField) return;

      // Check if this looks like a file upload zone
      const hasDropText = zone.textContent.toLowerCase().includes('drop') ||
        zone.textContent.toLowerCase().includes('upload') ||
        zone.textContent.toLowerCase().includes('browse');

      if (!hasDropText) return;

      // Find associated label
      let label = '';
      const container = zone.closest('.field, .form-field, [class*="question"], .mb-8');
      if (container) {
        const labelEl = container.querySelector('label, .label, .title');
        if (labelEl && !zone.contains(labelEl)) {
          label = cleanLabel(labelEl.textContent);
        }
      }

      if (!label) {
        // Try to get from nearby text
        const prevSibling = zone.previousElementSibling;
        if (prevSibling) {
          label = cleanLabel(prevSibling.textContent);
        }
      }

      if (!label) {
        label = `File Upload ${index + 1}`;
      }

      const isReq = label.includes('*') ||
        container?.classList.contains('required') ||
        container?.querySelector('[class*="required"]') !== null;

      fields.push({
        label: label,
        selector_id: zone.id || null,
        selector_name: null,
        selector_css: getSelector(zone),
        tag_name: 'div',
        input_type: 'file',
        options: null,
        required: isReq,
        placeholder: '',
        validation: { required: false, minLength: null, maxLength: null, pattern: null },
        current_value: '',
        disabled: false,
        readonly: false,
        class: zone.className || null,
        autocomplete: null,
        is_custom_component: true
      });
    });
  }

  // ============ EXTRACT CUSTOM COMPONENTS ============

  function extractCustomComponents(fields) {
    // Extract contenteditable divs
    const contentEditables = document.querySelectorAll('[contenteditable="true"], [contenteditable="plaintext-only"]');

    contentEditables.forEach((el, index) => {
      if (fields.some(f => f.selector_css === getSelector(el))) {
        return;
      }

      let label = '';
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const labelEl = document.getElementById(labelledBy);
        if (labelEl) {
          label = cleanLabel(labelEl.textContent);
        }
      }

      if (!label) {
        const container = el.closest('.field, .form-field, .form-group, [class*="field"]');
        if (container) {
          const titleEl = container.querySelector('.title, .label, label');
          if (titleEl) {
            label = cleanLabel(titleEl.textContent);
          }
        }
      }

      if (!label) {
        label = `Text Area ${index + 1}`;
      }

      const isReq = el.getAttribute('aria-required') === 'true' ||
        el.closest('.required') !== null;

      fields.push({
        label: label,
        selector_id: el.id || null,
        selector_name: null,
        selector_css: getSelector(el),
        tag_name: 'div',
        input_type: 'contenteditable',
        options: null,
        required: isReq,
        placeholder: '',
        validation: { required: false, minLength: null, maxLength: null, pattern: null },
        current_value: el.textContent || '',
        disabled: el.getAttribute('aria-disabled') === 'true',
        readonly: el.getAttribute('contenteditable') === 'false',
        class: el.className || null,
        autocomplete: null,
        is_custom_component: true
      });
    });

    // Extract custom radio groups (role="radiogroup")
    const radioGroups = document.querySelectorAll('[role="radiogroup"]');

    radioGroups.forEach((group, index) => {
      const existingRadio = fields.find(f => f.input_type === 'radio' &&
        group.contains(document.querySelector(f.selector_css)));
      if (existingRadio) return;

      let label = '';
      const labelledBy = group.getAttribute('aria-labelledby');
      if (labelledBy) {
        const labelEl = document.getElementById(labelledBy);
        if (labelEl) {
          label = cleanLabel(labelEl.textContent);
        }
      }

      if (!label) {
        const container = group.closest('.field, .form-field, [class*="field"]');
        if (container) {
          const titleEl = container.querySelector('.title, .label, label');
          if (titleEl) {
            label = cleanLabel(titleEl.textContent);
          }
        }
      }

      if (!label) {
        label = `Radio Group ${index + 1}`;
      }

      const options = [];
      const radios = group.querySelectorAll('[role="radio"]');
      radios.forEach(radio => {
        const optContainer = radio.closest('li') || radio.parentElement;
        const optText = optContainer?.textContent?.trim() || '';
        if (optText) {
          options.push({
            text: cleanLabel(optText),
            value: cleanLabel(optText),
            selected: radio.getAttribute('aria-checked') === 'true'
          });
        }
      });

      if (options.length === 0) return;

      fields.push({
        label: label,
        selector_id: group.id || null,
        selector_name: null,
        selector_css: getSelector(group),
        tag_name: 'div',
        input_type: 'radio',
        options: options,
        required: group.getAttribute('aria-required') === 'true',
        placeholder: '',
        validation: { required: false, minLength: null, maxLength: null, pattern: null },
        current_value: options.find(o => o.selected)?.value || '',
        disabled: group.getAttribute('aria-disabled') === 'true',
        readonly: false,
        class: group.className || null,
        autocomplete: null,
        is_custom_component: true
      });
    });

    // Extract custom dropdowns
    const customDropdowns = document.querySelectorAll('app-dropdown, .ng-dropdown, [class*="custom-dropdown"], [class*="custom-select"]');

    customDropdowns.forEach((dropdown, index) => {
      if (fields.some(f => f.selector_css === getSelector(dropdown))) {
        return;
      }

      let label = '';
      const labelDiv = dropdown.querySelector('.label, .form-label, [class*="label"]');
      if (labelDiv) {
        label = cleanLabel(labelDiv.textContent);
      }

      if (!label && dropdown.hasAttribute('label')) {
        label = dropdown.getAttribute('label');
      }

      if (!label) return;

      let options = [];
      const clickableArea = dropdown.querySelector('.value-area, .dropdown-toggle, [tabindex="0"]');

      if (clickableArea) {
        clickableArea.click();
        const startTime = Date.now();
        while (Date.now() - startTime < 100) { }

        const dropList = dropdown.querySelector('.drop-list, .dropdown-menu, [class*="options"]');
        if (dropList) {
          const optionsList = dropList.querySelectorAll('li, .option-item, [role="option"]');
          optionsList.forEach(opt => {
            const text = cleanLabel(opt.textContent);
            if (text && text !== 'Select') {
              options.push({
                text: text,
                value: opt.getAttribute('value') || opt.getAttribute('data-value') || text,
                selected: opt.classList.contains('selected') || opt.getAttribute('aria-selected') === 'true'
              });
            }
          });
        }

        clickableArea.click();
      }

      fields.push({
        label: label,
        selector_id: dropdown.id || null,
        selector_name: dropdown.getAttribute('name') || dropdown.getAttribute('formControlName') || null,
        selector_css: getSelector(dropdown),
        tag_name: 'custom-dropdown',
        input_type: 'select',
        options: options.length > 0 ? options : null,
        required: label.includes('*') || dropdown.classList.contains('required'),
        placeholder: 'Select',
        validation: { required: false, minLength: null, maxLength: null, pattern: null },
        current_value: dropdown.querySelector('.select-type, .selected-value')?.textContent?.trim() || '',
        disabled: dropdown.hasAttribute('disabled'),
        readonly: dropdown.hasAttribute('readonly'),
        class: dropdown.className || null,
        autocomplete: null,
        is_custom_component: true
      });
    });

    // Extract Material UI Selects / Autocompletes
    const muiDropdowns = document.querySelectorAll('.MuiSelect-select, [role="combobox"], .MuiAutocomplete-root');
    muiDropdowns.forEach((dropdown, index) => {
      if (fields.some(f => f.selector_css === getSelector(dropdown))) return;

      const container = dropdown.closest('.MuiFormControl-root, .form-group') || dropdown.parentElement;
      let label = '';
      if (container) {
          const labelEl = container.querySelector('.MuiInputLabel-root, label');
          if (labelEl) label = cleanLabel(labelEl.textContent);
      }

      if (!label && dropdown.hasAttribute('aria-label')) {
          label = dropdown.getAttribute('aria-label');
      }

      const labelledBy = dropdown.getAttribute('aria-labelledby');
      if (!label && labelledBy) {
         const idArr = labelledBy.split(' ');
         const labelTexts = idArr.map(id => document.getElementById(id)?.textContent).filter(Boolean);
         if (labelTexts.length > 0) label = cleanLabel(labelTexts.join(' '));
      }

      if (!label) label = `MUI Dropdown ${index + 1}`;

      const isReq = dropdown.getAttribute('aria-required') === 'true' || 
                    (container && container.querySelector('.MuiFormLabel-asterisk')) !== null;
      
      let description = '';
      if (container) {
         const helperText = container.querySelector('.MuiFormHelperText-root');
         if (helperText) description = helperText.textContent.trim();
      }

      const isMultiselect = dropdown.hasAttribute('multiple') || dropdown.closest('[multiple]') !== null;

      fields.push({
        label: label,
        selector_id: dropdown.id || null,
        selector_name: dropdown.getAttribute('name') || null,
        selector_css: getSelector(dropdown),
        tag_name: dropdown.tagName.toLowerCase(),
        input_type: isMultiselect ? 'multiselect' : 'select',
        options: null, // Note: MUI options are React portals, populated dynamically
        required: isReq,
        placeholder: dropdown.getAttribute('placeholder') || '',
        description: description,
        validation: { required: isReq, minLength: null, maxLength: null, pattern: null },
        current_value: dropdown.textContent?.trim() || '',
        disabled: dropdown.getAttribute('aria-disabled') === 'true',
        readonly: dropdown.getAttribute('aria-readonly') === 'true',
        class: dropdown.className || null,
        autocomplete: null,
        is_custom_component: true
      });
    });
  }

  // ============ MAIN EXTRACTION FUNCTION ============

  function analyzeFormFields() {
    const platform = detectPlatform();
    let fields = [];

    console.log(`Form Analyzer: Detected platform - ${platform}`);

    // TASK 4: Completely block analysis on formResponse URL (Google Forms)
    if (isGoogleFormsFormResponsePage()) {
      console.warn('Form Analyzer: Blocked – URL contains /formResponse');
      return getBlockedFormData('formResponse');
    }

    // TASK 1–2: If Google Form page has file upload, stop analysis; do not traverse or touch file inputs
    if (platform === 'google-forms' && hasGoogleFormsFileUpload()) {
      console.warn('Form Analyzer: Blocked – page contains file upload input');
      return getBlockedFormData('file_upload_page');
    }

    // For Microsoft Forms,and other forms  we need special handling
    if (platform === 'microsoft-forms') {
      fields = extractMicrosoftForms();
      console.log(`Form Analyzer: MS Forms extracted ${fields.length} fields`);
    } else if (platform === 'google-forms') {
      fields = extractGoogleForms();
    } else if (platform === 'airtable') {
      fields = extractAirtableForms();
    } else if (platform === 'f6s') {
      fields = extractF6SForms();
    } else if (platform === 'jotform') {
      fields = extractJotformForms();
    } else if (platform === 'typeform') {
      fields = extractTypeformForms();
    } else if (platform === 'tally') {
      fields = extractTallyForms();
    }
    else if (platform === 'notion') {
      fields = extractNotionForms();
    }
    else if (platform === 'accubate') {
      fields = extractAccubateForms();
    } else if (platform === 'zoho') {
      fields = extractZohoFormFields();
      console.log(`Form Analyzer: Zoho Forms extracted ${fields.length} fields`);
    } else if (platform === 'fillout') {
      fields = extractFilloutForms();
    }
    else {
      fields = extractGenericForms();
    }

    // Fallback to generic if platform-specific failed or found very few fields
    if (fields.length === 0 || (fields.length < 2 && platform !== 'generic')) {
      console.log('Form Analyzer: Platform-specific extraction found few fields, trying generic');
      const genericFields = extractGenericForms();

      // Merge unique fields from generic extraction
      const existingSelectors = new Set(fields.map(f => f.selector_css));
      const existingLabels = new Set(fields.map(f => f.label.toLowerCase()));

      genericFields.forEach(gf => {
        // Only add if not already captured
        if (!existingSelectors.has(gf.selector_css) && !existingLabels.has(gf.label.toLowerCase())) {
          fields.push(gf);
        }
      });
    }

    // Remove duplicates
    const seen = new Set();
    fields = fields.filter(field => {
      const key = field.selector_css || field.label;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Typeform-specific post processing to improve labels like "Radio Group 1"
    fields = postProcessTypeformFields(fields);

    let pageSignature = null;
    if (platform === 'google-forms') {
      pageSignature = getGoogleFormsPageSignature();
    } else if (platform === 'tally') {
      pageSignature = getTallyPageSignature();
    } else if (platform === 'accubate') {
      pageSignature = getAccubatePageSignature();
    } else if (window.location.hostname.includes('gust.com')) {
      pageSignature = getGustPageSignature();
    }

    // For Accubate and Gust: use normalizeUrl() to strip UTM/noise params but do NOT
    // embed the page_signature into the URL. The backend's buildPageKey()
    // combines page_url + page_signature into a composite cache key
    // (e.g. "https://accubate.app/ext/form/3861/1/apply::accubate:step_0").
    // This matches the Google Forms pattern exactly.
    const pageUrl = (platform === 'accubate' || window.location.hostname.includes('gust.com'))
      ? normalizeUrl(window.location.href)
      : window.location.href;

    return {
      total_fields: fields.length,
      required_fields_count: fields.filter(f => f.required).length,
      page_url: pageUrl,
      page_signature: pageSignature,
      page_title: document.title,
      timestamp: new Date().toISOString(),
      platform: platform,
      fields: fields
    };
  }

  // ============ EXECUTE AND SEND RESULTS ============

  const shouldAnalyzeThisFrame = !(isNotionHost() && window !== window.top);
  const formData = shouldAnalyzeThisFrame ? analyzeFormFields() : null;
  if (formData) {
    chrome.runtime.sendMessage({
      action: 'formAnalyzed',
      data: formData
    });
  }

  if (shouldAnalyzeThisFrame) {
    setupTypeformObserver();
  }

  setTimeout(() => {
    window.formAnalyzerExecuted = false;
  }, 1000);


  // ============ MESSAGE LISTENER ============
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (isNotionHost() && window !== window.top) {
      return false;
    }
    if (request.action === 'getFormData') {
      const data = analyzeFormFields();
      sendResponse(data);
    }
    return true;
  });

  // ============ AUTOFILL LOGIC ============

  // Listen for auto-fill commands from the side panel
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (isNotionHost() && window !== window.top) {
      return false;
    }

    if (message.action === 'autofillForm') {
      if (window.__sabAutofillInFlight) {
        console.log('Autofill request ignored: autofill already in progress in this frame');
        sendResponse({ status: 'busy', filled: 0, failed: 0, results: [] });
        return true;
      }

      // TASK 4: Block autofill on formResponse URL
      if (isGoogleFormsFormResponsePage()) {
        console.warn('Autofill: Blocked – URL contains /formResponse');
        sendResponse({ status: 'blocked', filled: 0, failed: 0, results: [], reason: 'formResponse' });
        return true;
      }
      // TASK 1–2: Block autofill when page has file upload (avoid touching protected iframe)
      if (location.hostname.includes('docs.google.com') && location.pathname.includes('/forms/') && hasGoogleFormsFileUpload()) {
        console.warn('Autofill: Blocked – page contains file upload input');
        sendResponse({ status: 'blocked', filled: 0, failed: 0, results: [], reason: 'file_upload_page' });
        return true;
      }
      console.log('Received autofill request with', message.data.length, 'fields');

      // Perform the autofill asynchronously
      window.__sabAutofillInFlight = true;
      autofillFormFieldsAsync(message.data).then(result => {
        console.log('Autofill complete:', result);
        sendResponse({
          status: 'complete',
          filled: result.filled,
          failed: result.failed,
          results: result.results
        });
      }).catch(error => {
        console.error('Autofill error:', error);
        sendResponse({
          success: false,
          error: error.message
        });
      }).finally(() => {
        window.__sabAutofillInFlight = false;
      });

      // Return true to indicate we'll send response asynchronously
      return true;
    }
  });

  async function autofillFormFieldsAsync(mappedData) {
    let filled = 0;
    let failed = 0;
    let results = [];
    const isGoogleForms = location.hostname.includes('docs.google.com') && location.pathname.includes('/forms/');
    const platform = detectPlatform();
    const isZoho = platform === 'zoho';
    const isTypeform = platform === 'typeform';

    // TASK 4: Completely block autofill on formResponse
    if (isGoogleFormsFormResponsePage()) {
      console.warn('Autofill: Blocked – formResponse URL');
      return { filled: 0, failed: 0, results: [] };
    }
    // TASK 1–2: Do not run autofill when page has file upload
    if (isGoogleForms && hasGoogleFormsFileUpload()) {
      console.warn('Autofill: Blocked – page contains file upload');
      return { filled: 0, failed: 0, results: [] };
    }

    console.log('=== AUTOFILL START ===');
    console.log('Total fields to fill:', mappedData.length);
    console.log('Is Google Forms:', isGoogleForms);
    console.log('Fields:', mappedData.map(f => ({ label: f.label, value: f.suggested_value, type: f.input_type })));

    // Blur any hidden focused elements first
    blurIfHiddenFocus();
    if (isGoogleForms) {
      document.body.focus();
      await sleep(200);
    }

    // Track GF containers already used — prevents duplicate-label fields (e.g. two "Email" questions)
    // from mapping to the same DOM container.
    const usedGFContainers = new Set();

    // Process fields sequentially to avoid race conditions with dropdowns
    for (let index = 0; index < mappedData.length; index++) {
      blurIfHiddenFocus();
      const field = mappedData[index];

      // Skip file upload fields completely
      if (field.input_type === 'file' || field.type === 'file' ||
        (field.label && field.label.toLowerCase().includes('upload'))) {
        console.log(`Field ${index + 1}: Skipping file upload field "${field.label}"`);
        continue;
      }

      let fieldResult = {
        label: field.label,
        suggested_value: field.suggested_value,
        success: false,
        strategy: 'not_found',
        selector: null,
        error: null
      };

      try {
        // Find the element using the best available selector
        let element = null;
        let foundStrategy = null;
        let foundSelector = null;

        console.log(`\n--- Field ${index + 1}: "${field.label}" → "${field.suggested_value}" (type: ${field.input_type}) ---`);

        // FOR GOOGLE FORMS: Always try label-based search FIRST (most reliable for multi-page)
        if (isGoogleForms) {
          console.log(`[GF] Trying label-based search first for "${field.label}"`);
          element = findGoogleFormsElementByLabel(field.label, usedGFContainers);
          if (element) {
            foundStrategy = 'google_forms_label';
            foundSelector = `label:"${field.label}"`;
            console.log(`[GF] ✓ Found element by label search`);
          }
        }

        // Support both formats: field.selector_id OR field.selectors.id
        const selectorId = field.selector_id || (field.selectors && field.selectors.id) || null;
        const selectorName = field.selector_name || (field.selectors && field.selectors.name) || null;
        const selectorCss = field.selector_css || (field.selectors && field.selectors.css) || null;

        if (!element && selectorId && selectorId !== '-') {
          element = document.getElementById(selectorId);
          if (element) {
            foundStrategy = 'id';
            foundSelector = `#${selectorId}`;
          }
          console.log(`Field ${index + 1}: Looking for #${selectorId}`);
        }

        if (!element && selectorName && selectorName !== '-') {
          element = document.querySelector(`[name="${selectorName}"]`);
          if (element) {
            foundStrategy = 'name';
            foundSelector = `[name="${selectorName}"]`;
          }
          console.log(`Field ${index + 1}: Looking for [name="${selectorName}"]`);
        }

        if (!element && field.target_selector) {
          element = document.querySelector(field.target_selector);
          console.log(`Field ${index + 1}: Looking for ${field.target_selector}`);
        }

        if (!element && selectorCss && selectorCss !== '-' && selectorCss !== 'input' && selectorCss !== 'select' && selectorCss !== 'textarea') {
          console.log(`Field ${index + 1}: Looking for selector_css: ${selectorCss}`);
          try {
            // Guard against invalid selectors like "#" which crash querySelector
            if (selectorCss !== '#') {
              element = document.querySelector(selectorCss);
            } else {
              console.warn(`Field ${index + 1}: Skipping invalid selector_css "#" for "${field.label}"`);
            }
          } catch (e) {
            console.warn(`Field ${index + 1}: Invalid selector_css "${selectorCss}"`, e);
            // Notion ids like "#:r5:" are invalid CSS selectors but valid element ids.
            if (!element && isNotionHost() && selectorCss.startsWith('#')) {
              const rawId = selectorCss.slice(1).replace(/\\:/g, ':');
              if (rawId) {
                element = document.getElementById(rawId) ||
                  document.querySelector(`[id="${rawId.replace(/"/g, '\\"')}"]`);
                if (element) {
                  foundStrategy = 'notion_id_fallback';
                  foundSelector = `[id="${rawId}"]`;
                }
              }
            }
          }
          if (element) {
            if (!foundStrategy) foundStrategy = 'css';
            if (!foundSelector) foundSelector = selectorCss;
          }
        }

        if (!element && field.selector) {
          element = document.querySelector(field.selector);
          if (element) {
            foundStrategy = 'selector';
            foundSelector = field.selector;
          }
          console.log(`Field ${index + 1}: Looking for selector: ${field.selector}`);
        }

        // Google Forms label search was already tried first above

        // Fallback: Find by Label Text (Google Forms - delegate to findGoogleFormsElementByLabel
        // which already handles container deduplication via usedGFContainers)
        if (!element && isGoogleForms) {
          console.log(`Field ${index + 1}: Fallback - finding by label "${field.label}" in GF containers...`);
          element = findGoogleFormsElementByLabel(field.label, usedGFContainers);
          if (element) {
            foundStrategy = 'label_search';
            foundSelector = `label:"${field.label}"`;
            console.log(`Field ${index + 1}: Found element by fallback GF label search`);
          }
        }

        // Fallback: Find by Label Text for Microsoft Forms
        if (!element) {
          const isMSForm = location.hostname.includes("forms.office.com") || location.hostname.includes("forms.microsoft.com");
          if (isMSForm) {
            console.log(`Field ${index + 1}: Trying Microsoft Forms fallback for "${field.label}"...`);
            const questionContainers = document.querySelectorAll('[data-automation-id="questionItem"], .office-form-question-content, [class*="__question"]');

            for (let i = 0; i < questionContainers.length; i++) {
              const container = questionContainers[i];
              const containerText = container.textContent || '';
              if (containerText.toLowerCase().includes(field.label.toLowerCase())) {
                element = container.querySelector('input:not([type="radio"]):not([type="checkbox"]):not([type="hidden"])') ||
                  container.querySelector('textarea') ||
                  container.querySelector('select') ||
                  container.querySelector('input[type="radio"]');
                if (element) {
                  foundStrategy = 'ms_forms_fallback';
                  foundSelector = `[data-automation-id="questionItem"]:nth-child(${i + 1}) input`;
                  break;
                }
              }
            }
          }
        }

        // Fallback: Find by Label Text for Tally.so (multi-page support)
        if (!element && location.hostname.includes('tally.so') && field.label) {
          console.log(`Field ${index + 1}: Trying Tally label fallback for "${field.label}"...`);
          const labelNorm = field.label.toLowerCase().trim();

          const tallyBlocks = Array.from(document.querySelectorAll('.tally-block'));
          for (const block of tallyBlocks) {
            if (!isVisible(block) || hasHiddenAncestor(block)) continue;
            const blockText = (block.textContent || '').toLowerCase();
            if (!blockText || (!blockText.includes(labelNorm) && !labelNorm.includes(blockText.trim()))) continue;

            // For checkbox-like fields (gender, etc.) use the group container
            if (field.input_type === 'checkbox' || field.type === 'checkbox') {
              element =
                block.closest('[data-block-type="CHECKBOX"]')?.parentElement ||
                block.closest('.tally-block') ||
                block;
            } else {
              // For text / textarea / other inputs, pick inner input if available
              element =
                block.querySelector('input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"]') ||
                block;
            }

            if (element) {
              foundStrategy = 'tally_label';
              foundSelector = `tally-label:"${field.label}"`;
              console.log(`Field ${index + 1}: Found element by Tally label in`, block);
              break;
            }
          }
        }

        // Fallback: Find by Label Text for Zoho Forms (use .fieldWrapper containers)
        if (!element && isZoho && field.label) {
          console.log(`Field ${index + 1}: Trying Zoho label fallback for "${field.label}"...`);
          const target = field.label.toLowerCase().replace(/\*/g, '').trim();
          const containers = Array.from(document.querySelectorAll('.fieldWrapper'));

          for (const c of containers) {
            const labelEl =
              c.querySelector('.fieldLabelTxt') ||
              c.querySelector('.fieldlabel') ||
              c.querySelector('label');
            const text = (labelEl?.textContent || '')
              .replace(/\*/g, '')
              .replace(/\s+/g, ' ')
              .trim()
              .toLowerCase();
            if (!text) continue;
            if (text === target || text.includes(target) || target.includes(text)) {
              element = c;
              foundStrategy = 'zoho_label';
              foundSelector = `zoho-label:"${field.label}"`;
              console.log(`Field ${index + 1}: Found element by Zoho label in`, c);
              break;
            }
          }
        }

        // Fallback: Find by Label Text for Notion forms
        if (!element && isNotionHost() && field.label) {
          console.log(`Field ${index + 1}: Trying Notion label fallback for "${field.label}"...`);
          const target = cleanLabel(field.label).toLowerCase();
          for (let attempt = 0; attempt < 4 && !element; attempt++) {
            const containers = Array.from(document.querySelectorAll('fieldset, main div[style*="margin-top"]'));
            for (const c of containers) {
              const titleEl = c.querySelector('h2.form-question-title, legend.form-question-title, h2, legend');
              const title = cleanLabel(titleEl?.textContent || '').toLowerCase();
              if (!title) continue;
              if (title !== target && !title.includes(target) && !target.includes(title)) continue;

              // Keep the whole question container. Notion handlers resolve the right inner clickable option.
              element = c;
              foundStrategy = 'notion_label';
              foundSelector = `notion-label:"${field.label}"`;
              console.log(`Field ${index + 1}: Found Notion question container by label`, c);
              break;
            }
            if (!element) await sleep(140);
          }
        }


        // Fallback: Find by Label Text for Typeform-like pages
        if (!element && isTypeform && field.label) {
          console.log(`Field ${index + 1}: Trying Typeform label fallback for "${field.label}"...`);
          const target = cleanLabel(field.label).toLowerCase().replace(/\s+/g, ' ').trim();
          const activeContainer = getTypeformActiveContainer();
          const tfContainers = activeContainer ? [activeContainer] : Array.from(document.querySelectorAll(
            '[data-qa="question-wrapper"], [data-qa="question"], [data-qa*="question-wrapper"], [data-testid="question-container"], [data-testid*="question"]'
          ));

          for (const c of tfContainers) {
            if (!isVisible(c) || hasHiddenAncestor(c)) continue;
            const heading = getTypeformLabel(c, { preferLegend: !!activeContainer }).toLowerCase().replace(/\s+/g, ' ').trim();
            if (!heading) continue;
            if (heading !== target && !heading.includes(target) && !target.includes(heading)) continue;

            const type = (field.input_type || field.type || '').toLowerCase();
            if (type === 'select') {
              element = c.querySelector('[role="combobox"], [role="listbox"], button[aria-haspopup="listbox"], button[aria-haspopup="dialog"], select') || c;
            } else if (type === 'checkbox') {
              element = c.querySelector('[role="checkbox"], input[type="checkbox"], [data-qa*="choice"]') || c;
            } else if (type === 'radio') {
              element = c.querySelector('[role="radio"], input[type="radio"], [data-qa*="choice"]') || c;
            } else {
              element = c.querySelector('input, textarea, [role="combobox"], [role="listbox"], [role="radio"], [role="checkbox"]') || c;
            }

            if (element) {
              foundStrategy = 'typeform_label';
              foundSelector = `typeform-label:"${field.label}"`;
              console.log(`Field ${index + 1}: Found Typeform field by label`, c);
              break;
            }
          }
        }

        if (!element) {
          console.warn(`Field ${index + 1}: Element not found for "${field.label}"`, {
            selector_id: field.selector_id,
            selector_name: field.selector_name,
            target_selector: field.target_selector,
            selector_css: field.selector_css
          });
          failed++;
          fieldResult.success = false;
          fieldResult.error = 'Element not found';
          results.push(fieldResult);
          continue;
        }

        // Skip visibility check for Google Forms when found via label search
        // (label search already ensures container is visible)
        const isNotion = isNotionHost();
        const isStrictVisibilityNeeded = !isGoogleForms;
        const skipVisibilityCheck =
          (isGoogleForms && (foundStrategy === 'google_forms_label' || foundStrategy === 'label_search')) ||
          isNotion;

        if (!skipVisibilityCheck) {
          let visibleElement = element;

          // Zoho: sometimes selector points to hidden label / select; switch to visible field wrapper
          if (isZoho && (!isVisible(visibleElement) || hasHiddenAncestor(visibleElement))) {
            const zohoContainer =
              element.closest('.fieldWrapper') ||
              element.closest('.fieldContainer') ||
              element.closest('.zfFieldDiv_cont') ||
              element.closest('.fieldtypeText');

            if (zohoContainer && isVisible(zohoContainer) && !hasHiddenAncestor(zohoContainer)) {
              console.log(`Field ${index + 1}: Original element hidden, using Zoho container instead for "${field.label}"`);
              element = zohoContainer;
              visibleElement = zohoContainer;
            }
          }

          if (!isVisible(visibleElement) || hasHiddenAncestor(visibleElement)) {
            console.warn(`Field ${index + 1}: Element found but not visible for "${field.label}"`);

            failed++;
            fieldResult.success = false;
            fieldResult.error = 'Element not visible';
            results.push(fieldResult);
            continue;
          }
        }

        console.log(`Field ${index + 1}: Found element for "${field.label}"`, element);
        fieldResult.strategy = foundStrategy;
        fieldResult.selector = foundSelector;

        // Check if element is a file input or inside a file upload section
        if (element.type === 'file' || element.closest('[data-file-upload]') ||
          element.closest('.freebirdFormviewerComponentsQuestionFileupload')) {
          console.log(`Field ${index + 1}: Skipping file upload element`);
          continue;
        }

        try {
          const fillStatus = await fillElement(element, field);

          if (fillStatus.success) {
            filled++;
            fieldResult.success = true;
            console.log(`Field ${index + 1}: Successfully filled "${field.label}" with "${field.suggested_value}"`);
            highlightElement(element);
          } else {
            failed++;
            console.warn(`Field ${index + 1}: Failed to fill "${field.label}"`);
          }
        } catch (fillError) {
          console.error(`Field ${index + 1}: Fill error for "${field.label}":`, fillError);
          failed++;
          fieldResult.error = fillError.message;
        }

        results.push(fieldResult);

        // Add delay between fields for Google Forms to prevent state corruption
        if (isGoogleForms) {
          blurIfHiddenFocus();
          // Longer delay after dropdown fields (they need more time to close and save)
          const isDropdownField = field.input_type === 'select' || field.type === 'select' ||
            (element && element.getAttribute && element.getAttribute('role') === 'listbox');
          await sleep(isDropdownField ? 600 : 200);
        }

      } catch (error) {
        console.error(`Field ${index + 1}: Error filling "${field.label}":`, error);
        failed++;
      }
    }

    // Final blur to release any focused hidden elements
    blurIfHiddenFocus();

    console.log(`Autofill complete: ${filled} filled, ${failed} failed`);
    return { filled, failed, results };
  }

  // ============ ZOHO FORMS SPECIFIC FILLER ============
  async function fillZohoSpecificField(container, field) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // 1. SELECT (dropdowns and Select2)
    const select = container.querySelector('select');
    if (select || field.input_type === 'select') {
      const options = select ? Array.from(select.options) : [];
      const match = options.find(o =>
        o.value.toLowerCase() === String(field.suggested_value).toLowerCase() ||
        o.text.trim().toLowerCase() === String(field.suggested_value).toLowerCase() ||
        o.text.trim().toLowerCase().includes(String(field.suggested_value).toLowerCase())
      );

      if (match && select) {
        select.value = match.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));

        // Update Select2 UI if present
        const select2Container = container.querySelector('.select2-container');
        if (select2Container) {
          const rendered = select2Container.querySelector('.select2-selection__rendered');
          if (rendered) {
            rendered.textContent = match.text;
            rendered.title = match.text;
          }
        }
        return { success: true };
      }
      return { success: false, error: 'Zoho Select option not found' };
    }

    // 2. RADIO
    if (field.input_type === 'radio' || container.querySelector('input[type="radio"]')) {
      const radios = container.querySelectorAll('input[type="radio"]');
      for (const radio of radios) {
        const labelEl = container.querySelector(`label[for="${radio.id}"]`) || radio.closest('label') || radio.parentElement;
        const labelText = labelEl ? labelEl.textContent.trim().toLowerCase() : radio.value.toLowerCase();
        const targetValue = String(field.suggested_value).toLowerCase();

        if (labelText.includes(targetValue) || targetValue.includes(labelText) || radio.value.toLowerCase() === targetValue) {
          radio.scrollIntoView({ block: 'center', behavior: 'instant' });
          await sleep(50);
          radio.click();
          radio.dispatchEvent(new Event('change', { bubbles: true }));
          return { success: true };
        }
      }
      return { success: false, error: 'Zoho Radio option not found' };
    }

    // 3. CHECKBOX
    if (field.input_type === 'checkbox' || container.querySelector('input[type="checkbox"]')) {
      const checkboxes = container.querySelectorAll('input[type="checkbox"]');
      const targetValues = String(field.suggested_value).toLowerCase().split(',').map(v => v.trim());
      let matched = false;

      for (const checkbox of checkboxes) {
        const labelEl = container.querySelector(`label[for="${checkbox.id}"]`) || checkbox.closest('label') || checkbox.parentElement;
        const labelText = labelEl ? labelEl.textContent.trim().toLowerCase() : checkbox.value.toLowerCase();

        const shouldCheck = targetValues.some(tv => labelText.includes(tv) || checkbox.value.toLowerCase() === tv);
        if (shouldCheck) {
          checkbox.scrollIntoView({ block: 'center', behavior: 'instant' });
          await sleep(50);
          if (!checkbox.checked) {
            checkbox.click();
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
          }
          matched = true;
        }
      }
      return matched ? { success: true } : { success: false, error: 'Zoho Checkbox option not found' };
    }

    // 4. DATE
    if (field.input_type === 'date' || container.querySelector('input.hasDatepicker') || container.querySelector('input[type="date"]')) {
      const dateInput = container.querySelector('input.hasDatepicker') || container.querySelector('input[type="date"]');
      if (dateInput) {
        dateInput.scrollIntoView({ block: 'center', behavior: 'instant' });
        dateInput.focus();

        let dateValue = field.suggested_value;
        const subInfo = (container.querySelector('.formSubInfoText')?.textContent || '').trim();
        const typeTextAttr = container.querySelector('.fieldtypeText')?.getAttribute('elname') || '';
        const formatHints = (subInfo + ' ' + typeTextAttr).toLowerCase();

        // Convert to Date
        let d = new Date(dateValue);
        let day, month, year;

        const m1 = String(dateValue).match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (m1) {
          day = parseInt(m1[1], 10); month = parseInt(m1[2], 10); year = parseInt(m1[3], 10);
          d = new Date(year, month - 1, day);
        } else {
          const m2 = String(dateValue).match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
          if (m2) {
            year = parseInt(m2[1], 10); month = parseInt(m2[2], 10); day = parseInt(m2[3], 10);
            d = new Date(year, month - 1, day);
          }
        }

        if (!isNaN(d.getTime())) {
          const dd = String(d.getDate()).padStart(2, '0');
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const yyyy = String(d.getFullYear());
          const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          const mmm = shortMonths[d.getMonth()];

          if (formatHints.includes('dd-mmm-yyyy') || formatHints.includes('dd-m-yy')) {
            dateValue = `${dd}-${mmm}-${yyyy}`;
          } else if (formatHints.includes('dd-mm-yyyy')) {
            dateValue = `${dd}-${mm}-${yyyy}`;
          } else if (formatHints.includes('mm-dd-yyyy')) {
            dateValue = `${mm}-${dd}-${yyyy}`;
          } else if (formatHints.includes('yyyy-mm-dd')) {
            dateValue = `${yyyy}-${mm}-${dd}`;
          } else if (formatHints.includes('dd/mm/yyyy')) {
            dateValue = `${dd}/${mm}/${yyyy}`;
          } else if (formatHints.includes('mm/dd/yyyy')) {
            dateValue = `${mm}/${dd}/${yyyy}`;
          } else if (dateInput.type !== 'date') {
            // Zoho's default Indian forms often fallback to dd-MMM-yyyy or dd-MM-yyyy
            dateValue = `${dd}-${mmm}-${yyyy}`;
          } else {
            // HTML5 input type="date"
            dateValue = `${yyyy}-${mm}-${dd}`;
          }
        }

        dateInput.value = dateValue;
        dateInput.dispatchEvent(new Event('input', { bubbles: true }));
        dateInput.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Enter' }));
        dateInput.dispatchEvent(new Event('change', { bubbles: true }));
        dateInput.dispatchEvent(new Event('blur', { bubbles: true }));

        if (typeof window.ZFLive !== 'undefined' && window.ZFLive.validateFieldConstraint) {
          try { window.ZFLive.validateFieldConstraint(dateInput); } catch (e) { }
        }
        if (typeof window.checkDatePicker !== 'undefined') {
          try { window.checkDatePicker(dateInput); } catch (e) { }
        }
        return { success: true };
      }
    }

    // 5. STANDARD TEXT / NUMBER / TEXTAREA
    const specificCss = field.selector_css ? field.selector_css.replace('#', '') : '';
    let input = container.querySelector(`input[id="${specificCss}"]`) || container.querySelector('input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"])') || container.querySelector('textarea');

    if (input) {
      input.scrollIntoView({ block: 'center', behavior: 'instant' });
      input.focus();
      input.value = field.suggested_value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('blur', { bubbles: true }));
      return { success: true };
    }

    return null; // Let fallback handle it if nothing matched
  }

  async function fillElement(element, field) {
    if (!element || typeof element !== 'object') {
      return { success: false, error: 'Invalid element reference' };
    }

    const tagName = element.tagName ? element.tagName.toLowerCase() : field.tag_name;
    const inputType = element.type ? element.type.toLowerCase() : field.input_type;
    const fieldType = field.type ? field.type.toLowerCase() : '';
    const isGoogleForms = location.hostname.includes('docs.google.com') && location.pathname.includes('/forms/');

    console.log(`Filling element: ${tagName}, type: ${inputType}, fieldType: ${fieldType}, value: ${field.suggested_value}`);

    try {
      // GOOGLE FORMS SPECIFIC HANDLING
      if (isGoogleForms) {
        console.log('[GF Fill] Using Google Forms specific handlers');

        // Date FIRST (before text) - so date fields are never treated as text
        if (field.input_type === 'date' || fieldType === 'date' || inputType === 'date' ||
          (tagName === 'input' && element.type === 'date') ||
          (element.querySelector && element.querySelector('input[type="date"]')) ||
          (element.getAttribute('role') === 'listitem' && field.label && field.label.toLowerCase().includes('date')) ||
          (element.querySelectorAll && element.querySelectorAll('input[type="text"]').length >= 2 && field.input_type === 'date')) {
          console.log('[GF Date] Date field detected! inputType:', inputType, 'fieldType:', fieldType);
          if (tagName === 'input' && (inputType === 'date' || element.type === 'date')) {
            const value = field.suggested_value;
            let isoDate = value;
            const dmyMatch = String(value).match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
            const ymdMatch = String(value).match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
            if (dmyMatch) isoDate = `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
            else if (ymdMatch) isoDate = `${ymdMatch[1]}-${ymdMatch[2].padStart(2, '0')}-${ymdMatch[3].padStart(2, '0')}`;
            else {
              const dateObj = new Date(value);
              if (!isNaN(dateObj.getTime())) isoDate = dateObj.toISOString().split('T')[0];
            }
            element.scrollIntoView({ block: 'center', behavior: 'instant' });
            element.focus();
            element.value = isoDate;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            await sleep(50);
            element.dispatchEvent(new Event('change', { bubbles: true }));
            await sleep(50);
            element.blur();
            return { success: true };
          }
          const container = element.getAttribute('role') === 'listitem' ? element : (element.closest('[role="listitem"]') || element);
          return await fillGoogleFormsDate(container, field.suggested_value);
        }

        // Text input
        if (tagName === 'input' && ['text', 'email', 'tel', 'url', 'number'].includes(inputType)) {
          return await fillGoogleFormsTextField(element, field.suggested_value);
        }

        // Textarea
        if (tagName === 'textarea') {
          return await fillGoogleFormsTextField(element, field.suggested_value);
        }

        // Dropdown (listbox)
        if (element.getAttribute('role') === 'listbox' || field.input_type === 'select' || fieldType === 'select') {
          return await fillGoogleFormsDropdown(element, field);
        }

        // Checkbox group
        if (field.input_type === 'checkbox' || fieldType === 'checkbox' ||
          element.getAttribute('role') === 'checkbox' || element.querySelector('[role="checkbox"]')) {
          const container = element.closest('[role="listitem"]') || element;
          return await fillGoogleFormsCheckbox(container, field.suggested_value);
        }

        // Radio group
        // RADIO (Google Forms + Custom)
        if (
          field.input_type === 'radio' ||
          fieldType === 'radio' ||
          element.querySelector('input[type="radio"]')
        ) {
          const container =
            element.closest('[role="listitem"]') ||
            element.closest('[id^="question-"]') ||
            element;

          // Google Forms
          if (location.hostname.includes('docs.google.com')) {
            return await fillGoogleFormsRadio(container, field.suggested_value);
          }

          // Custom / Accubate / React forms
          return await fillCustomRadio(container, field.suggested_value);
        }
      }

      // ACCUBATE SPECIFIC HANDLING
      const isAccubate = field.platform === 'accubate' || (
        document.querySelector('[id^="question-"]') &&
        document.querySelector('.ql-editor')
      );
      if (isAccubate) {
        // 1. RICHTEXT / QUILL EDITOR
        if (field.input_type === 'richtext' || fieldType === 'richtext') {
          // Strategy 1: element IS the question container (from selector_css of container)
          let quillEl = element.querySelector?.('.ql-editor[contenteditable="true"]');

          // Strategy 2: element is inside a question container
          if (!quillEl) {
            const qContainer = element.closest?.('[id^="question-"]') || element.closest?.('.pb-5.space-y-2');
            quillEl = qContainer?.querySelector('.ql-editor[contenteditable="true"]');
          }

          // Strategy 3: Find by label text among all Quill editors on page
          if (!quillEl && field.label) {
            const labelNorm = field.label.toLowerCase().replace(/\s+/g, ' ').trim();
            const allQContainers = Array.from(document.querySelectorAll('[id^="question-"], .pb-5.space-y-2'));
            for (const qc of allQContainers) {
              const labelEl = qc.querySelector('.text-base.font-medium, [for], label');
              const labelText = (labelEl?.textContent || '').toLowerCase().replace(/\s+/g, ' ').trim();
              if (labelText && (labelText.includes(labelNorm.slice(0, 20)) || labelNorm.includes(labelText.slice(0, 20)))) {
                quillEl = qc.querySelector('.ql-editor[contenteditable="true"]');
                if (quillEl) break;
              }
            }
          }

          if (quillEl) {
            quillEl.scrollIntoView({ block: 'center', behavior: 'instant' });
            await sleep(80);
            quillEl.focus();
            await sleep(60);
            // Clear existing content then insert text
            document.execCommand('selectAll', false, null);
            document.execCommand('delete', false, null);
            document.execCommand('insertText', false, field.suggested_value);
            quillEl.dispatchEvent(new Event('input', { bubbles: true }));
            quillEl.dispatchEvent(new Event('change', { bubbles: true }));
            await sleep(100);
            quillEl.blur();
            console.log('[Accubate Richtext] Filled:', field.label);
            return { success: true };
          }
          return { success: false, error: 'Quill editor not found in container' };
        }


        // 2. RADIO (Accubate custom radio with fillCustomRadio)
        if (field.input_type === 'radio' || fieldType === 'radio' ||
          element.querySelector?.('input[type="radio"]')) {
          const radioContainer =
            element.closest('[id^="question-"]') ||
            element.closest('.pb-5.space-y-2') ||
            element;
          return await fillCustomRadio(radioContainer, field.suggested_value);
        }

        // 3. CHECKBOX (Accubate switch/checkbox)
        if (field.input_type === 'checkbox' || fieldType === 'checkbox') {
          const switchBtn = element.tagName?.toLowerCase() === 'button' ? element :
            element.querySelector?.('button[role="switch"]');
          if (switchBtn) {
            const isOn = switchBtn.getAttribute('aria-checked') === 'true';
            const wantOn = ['true', 'yes', '1', 'on'].includes(String(field.suggested_value).toLowerCase());
            if (isOn !== wantOn) {
              switchBtn.scrollIntoView({ block: 'center' });
              await sleep(60);
              switchBtn.click();
            }
            return { success: true };
          }
        }
      }

      // JOTFORM HANDLING
      if (location.hostname.includes('jotform.com')) {
        const jfContainer =
          element.closest?.('.form-line') ||
          element.closest?.('.form-input-wide') ||
          element.closest?.('.form-input') ||
          element;

        if (field.input_type === 'date' || fieldType === 'date' || (field.label && field.label.toLowerCase().includes('date'))) {
          return await fillJotformDate(jfContainer, field.suggested_value);
        }
        if (field.input_type === 'select' || fieldType === 'select' || element.tagName?.toLowerCase() === 'select') {
          return await fillJotformDropdown(jfContainer, field.suggested_value);
        }
        if (field.input_type === 'checkbox' || fieldType === 'checkbox' || element.type === 'checkbox' || element.querySelector('input[type="checkbox"], [role="checkbox"]')) {
          return await fillJotformCheckbox(jfContainer, field.suggested_value);
        }
        if (field.input_type === 'radio' || fieldType === 'radio' || element.type === 'radio' || element.querySelector('input[type="radio"], [role="radio"]')) {
          return await fillJotformRadio(jfContainer, field.suggested_value);
        }
      }

      // ZOHO FORMS HANDLING (name groups, select2, date, phone, etc.)
      if (location.hostname.includes('zohopublic.in') || location.hostname.includes('forms.zoho.com')) {
        // Find the best container: fieldWrapper > fieldContainer > zfFieldDiv_cont > parent
        const zohoContainer =
          element.closest('.fieldWrapper') ||
          element.closest('.fieldContainer') ||
          element.closest('.zfFieldDiv_cont') ||
          element.closest('.fieldtypeText') ||
          element.parentElement ||
          element;

        const zohoResult = await fillZohoSpecificField(zohoContainer, field);
        if (zohoResult && zohoResult.success) {
          return zohoResult;
        }
      }

      // TYPEFORM HANDLING
      if (isTypeformLikePage()) {
        const tfContainer =
          element.closest?.('[data-qa="question-wrapper"]') ||
          element.closest?.('[data-qa="question"]') ||
          element.closest?.('[data-testid="question-container"]') ||
          element.closest?.('[data-qa*="question-wrapper"]') ||
          element.closest?.('[data-testid*="question"]') ||
          element.closest?.('[role="group"]') ||
          element;

        if (field.input_type === 'select' || fieldType === 'select' || element.getAttribute('role') === 'listbox' || element.getAttribute('role') === 'combobox') {
          return await fillTypeformDropdown(tfContainer, field.suggested_value);
        }
        if (field.input_type === 'checkbox' || fieldType === 'checkbox' || element.getAttribute('role') === 'checkbox' || element.querySelector('[role="checkbox"]')) {
          return await fillTypeformCheckbox(tfContainer, field.suggested_value);
        }
        if (field.input_type === 'radio' || fieldType === 'radio' || element.getAttribute('role') === 'radiogroup' || element.querySelector('[role="radio"], input[type="radio"]')) {
          return await fillTypeformRadio(tfContainer, field.suggested_value);
        }
      }

      // TALLY.SO HANDLING (UPDATED)
      if (location.hostname.includes('tally.so')) {
        console.log('[Tally Fill] Working on:', field.label);

        // Poora question block dhoondhein
        const block = element.closest('.tally-block') || element;

        // 1. Checkboxes Handling (Gender etc.)
        if (
          (block.getAttribute && block.getAttribute('data-block-type') === 'CHECKBOX') ||
          field.input_type === 'checkbox'
        ) {
          const targets = String(field.suggested_value || '')
            .toLowerCase()
            .split(',')
            .map(v => v.trim())
            .filter(Boolean);

          const labelEl = block.querySelector('label') || block;
          const optionText = (labelEl.innerText || labelEl.textContent || '')
            .toLowerCase()
            .trim();

          if (targets.some(t => optionText === t || optionText.includes(t))) {
            const input = block.querySelector('input[type="checkbox"]');
            if (input && !input.checked) {
              labelEl.scrollIntoView({ block: 'center' });
              await sleep(50);
              labelEl.click(); // Label click se state update hoti hai
              console.log('[Tally Fill] Checked:', optionText);
              return { success: true };
            }
          }
        }

        // 2. Text / Email / Phone / Address Inputs (Nationality, etc.)
        const textInput =
          block.querySelector('input[type="text"], input[type="email"], input[type="tel"], textarea') ||
          (element.matches && element.matches('input, textarea') ? element : null);

        if (textInput) {
          textInput.scrollIntoView({ block: 'center' });
          textInput.focus();

          const valToFill = field.suggested_value || '';
          textInput.value = valToFill;

          textInput.dispatchEvent(new Event('input', { bubbles: true }));
          textInput.dispatchEvent(new Event('change', { bubbles: true }));

          await sleep(50);
          textInput.blur();
          console.log('[Tally Fill] Filled text field:', field.label, '→', valToFill);
          return { success: true };
        }
      }

      // --- UPDATED NOTION HANDLING BLOCK ---
      if (isNotionHost()) {
        console.log('[Notion Fill] Field:', field.label, 'Target:', field.suggested_value);

        // Keep Notion-specific logic isolated so other platforms remain unchanged
        const notionContainer =
          element.closest('fieldset, main div[style*="margin-top"], form') ||
          element.parentElement ||
          element;
        const elementRole = (element.getAttribute && element.getAttribute('role')) || '';
        const elementInputType = (element.type || '').toLowerCase();

        // 1) Dropdown / select
        const hasNotionDropdown =
          field.input_type === 'select' ||
          fieldType === 'select' ||
          elementRole === 'combobox' ||
          elementRole === 'listbox' ||
          (element.matches && element.matches('select, [role="combobox"], [role="listbox"], [role="button"][aria-haspopup="listbox"], button[aria-haspopup="listbox"]')) ||
          (notionContainer.querySelector &&
            notionContainer.querySelector('select, [role="combobox"], [role="listbox"], [role="button"][aria-haspopup="listbox"], button[aria-haspopup="listbox"]'));
        if (hasNotionDropdown) {
          return await fillNotionDropdown(notionContainer, field.suggested_value);
        }

        // 2) Checkbox / radio options
        const hasNotionChoice =
          field.input_type === 'checkbox' ||
          field.input_type === 'radio' ||
          fieldType === 'checkbox' ||
          fieldType === 'radio' ||
          elementInputType === 'checkbox' ||
          elementInputType === 'radio' ||
          elementRole === 'checkbox' ||
          elementRole === 'radio' ||
          elementRole === 'radiogroup' ||
          (notionContainer.querySelector &&
            notionContainer.querySelector('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"]'));
        if (hasNotionChoice) {
          return await fillNotionCheckboxOrRadio(notionContainer, field.suggested_value);
        }

        // 3) Date fields
        if (
          field.input_type === 'date' ||
          fieldType === 'date' ||
          elementInputType === 'date' ||
          (field.label && field.label.toLowerCase().includes('date'))
        ) {
          return await fillNotionDate(notionContainer, field.suggested_value);
        }

        // 4) Text-like inputs only (do not inject text into radio/select)
        const textLikeTypes = new Set(['text', 'email', 'tel', 'url', 'number', 'search']);
        if (
          tagName === 'input' &&
          textLikeTypes.has(elementInputType || 'text') &&
          !element.readOnly
        ) {
          element.scrollIntoView({ block: 'center' });
          element.focus();
          element.value = field.suggested_value;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          element.blur();
          return { success: true };
        }

        if (tagName === 'textarea' && !element.readOnly) {
          element.scrollIntoView({ block: 'center' });
          element.focus();
          element.value = field.suggested_value;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          element.blur();
          return { success: true };
        }

        const notionTextInput = notionContainer.querySelector(
          'textarea, input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"])'
        );
        if (notionTextInput && !notionTextInput.readOnly) {
          notionTextInput.scrollIntoView({ block: 'center' });
          notionTextInput.focus();
          notionTextInput.value = field.suggested_value;
          notionTextInput.dispatchEvent(new Event('input', { bubbles: true }));
          notionTextInput.dispatchEvent(new Event('change', { bubbles: true }));
          notionTextInput.blur();
          return { success: true };
        }
      }
      // --- END NOTION BLOCK ---

      if (field.is_custom_component || field.tag_name === 'custom-dropdown') {
        return await fillCustomDropdown(element, field);
      }

      // Checkbox Groups (non-Google Forms)
      if (fieldType === 'checkbox' || field.input_type === 'checkbox' || element.getAttribute('role') === 'checkbox' || element.querySelector('[role="checkbox"]')) {
        let checkboxes = [];
        let container = null;

        if (element.getAttribute('role') === 'checkbox') {
          let parent = element.parentElement;
          let depth = 0;
          while (parent && depth < 10) {
            if (parent.getAttribute('role') === 'listitem') {
              container = parent;
              break;
            }
            parent = parent.parentElement;
            depth++;
          }
          if (!container) container = element.closest("[data-item-id]") || element.closest("[role='listitem']");
          if (container) checkboxes = Array.from(container.querySelectorAll('[role="checkbox"]'));
        } else {
          container = element;
          checkboxes = Array.from(element.querySelectorAll('[role="checkbox"]'));
        }

        if (container) {
          const htmlCheckboxes = Array.from(container.querySelectorAll('input[type="checkbox"]'));
          if (htmlCheckboxes.length > 0) checkboxes = [...checkboxes, ...htmlCheckboxes];
        }

        const valuesToCheck = String(field.suggested_value).split(',').map(v => v.trim().toLowerCase());
        let matched = false;

        for (const checkbox of checkboxes) {
          const cbLabel = (checkbox.getAttribute('aria-label') || checkbox.getAttribute('data-answer-value') || checkbox.textContent || '').trim().toLowerCase();
          const cbValue = (checkbox.value || '').toLowerCase();
          const shouldCheck = valuesToCheck.some(val => cbLabel === val || cbLabel.includes(val) || cbValue === val);

          if (shouldCheck) {
            let clickable = checkbox;
            const gfContainer = checkbox.closest('.docssharedWizToggleLabeledContainer');
            if (gfContainer) clickable = gfContainer;
            clickable.scrollIntoView({ block: 'center', behavior: 'instant' });
            await sleep(50);
            if (isGoogleForms) {
              safeGoogleFormsClick(clickable);
            } else {
              clickable.click();
            }
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
            matched = true;
            await sleep(100);
          }
        }
        return { success: matched };
      }

      // Radio Groups
      if (element.getAttribute('role') === 'radiogroup' || inputType === 'radio' || field.input_type === 'radio' || element.querySelector('input[type="radio"]') || element.querySelector('[role="radio"]')) {
        let radios = [];
        if (inputType === 'radio') {
          if (element.name && element.name !== '-' && !element.name.startsWith('r')) {
            radios = Array.from(document.querySelectorAll(`input[type="radio"][name="${element.name}"]`));
          }
          if (radios.length <= 1) {
            const container = element.closest('[data-automation-id="questionItem"]') || element.closest('.office-form-question') || element.closest('[role="radiogroup"]') || element.closest('.docssharedWizToggleLabeledContainer')?.parentElement;
            if (container) {
              radios = Array.from(container.querySelectorAll('input[type="radio"]'));
              if (radios.length === 0) radios = Array.from(container.querySelectorAll('[role="radio"], [class*="radio-button"], [class*="choice-item"]'));
            }
          }
          if (radios.length === 0) radios = [element];
        } else {
          radios = Array.from(element.querySelectorAll('input[type="radio"]'));
        }
        if (radios.length === 0) radios = Array.from(element.querySelectorAll('[role="radio"]'));

        for (const radio of radios) {
          let radioLabel = '';
          let radioValue = '';
          let radioText = '';

          if (radio.tagName.toLowerCase() === 'input') {
            const labelEl = radio.closest('label') || radio.parentElement?.querySelector('label') || radio.nextElementSibling || radio.parentElement?.textContent;
            radioText = (labelEl.textContent || labelEl).trim();
            radioValue = radio.value;
          } else {
            radioValue = (radio.getAttribute('data-value') || radio.getAttribute('aria-label') || '').trim();
            radioText = (radio.getAttribute('aria-label') || radio.textContent || '').trim();
          }

          const suggested = String(field.suggested_value).toLowerCase().trim();
          const rTxt = radioText.toLowerCase();
          let isMatch = (radioValue.toLowerCase() === suggested || rTxt === suggested);
          if (!isMatch && rTxt.includes(suggested)) {
            if (suggested === 'man' && rTxt.includes('woman')) isMatch = false;
            else if (suggested === 'male' && rTxt.includes('female')) isMatch = false;
            else isMatch = true;
          }

          if (isMatch) {
            let clickable = radio;
            const googeContainer = radio.closest('.docssharedWizToggleLabeledContainer');
            if (googeContainer) clickable = googeContainer;
            const msContainer = radio.closest('[class*="choice-item"]') || radio.closest('.office-form-question-choice') || radio.closest('label');
            if (msContainer) clickable = msContainer;

            clickable.scrollIntoView({ block: 'center', behavior: 'instant' });
            await sleep(60);
            if (isGoogleForms) {
              safeGoogleFormsClick(clickable);
            } else {
              clickable.click();
            }
            radio.dispatchEvent(new Event('change', { bubbles: true }));
            radio.dispatchEvent(new Event('input', { bubbles: true }));
            await sleep(100);
            return { success: true };
          }
        }
        return { success: false };
      }

      // Google Forms custom dropdown (role="listbox")
      if (element.getAttribute('role') === 'listbox' || fieldType === 'select' || field.input_type === 'select') {
        if (isGoogleForms) {
          return await fillGoogleFormsDropdown(element, field);
        }
      }

      if (tagName === 'select') {
        const options = Array.from(element.options);
        const matchingOption = options.find(opt => opt.value === field.suggested_value || opt.text === field.suggested_value || opt.text.trim() === field.suggested_value);
        if (matchingOption) {
          element.value = matchingOption.value;
          element.selectedIndex = matchingOption.index;
          element.dispatchEvent(new Event('change', { bubbles: true }));
          element.dispatchEvent(new Event('input', { bubbles: true }));
          if (isGoogleForms && element.blur) element.blur();
          return { success: true };
        }
        return { success: false };
      } else if (inputType === 'checkbox') {
        const shouldCheck = ['true', 'yes', '1', 'on', true].includes(String(field.suggested_value).toLowerCase());
        element.checked = shouldCheck;
        element.dispatchEvent(new Event('change', { bubbles: true }));
        if (isGoogleForms && element.blur) element.blur();
        return { success: true };
      } else if (inputType === 'file') {
        return { success: false, error: 'Cannot auto-fill file inputs' };
      } else if (inputType === 'date' || fieldType === 'date') {
        let dateValue = field.suggested_value;
        let day = '', month = '', year = '';
        if (dateValue) {
          const dateStr = String(dateValue).trim();
          let match = dateStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})$/);
          if (match) {
            [, day, month, year] = match;
            year = parseInt(year) < 50 ? `20${year.padStart(2, '0')}` : `19${year}`;
          }
          if (!day) {
            match = dateStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
            if (match) [, day, month, year] = match;
          }
          if (!day) {
            match = dateStr.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
            if (match) [, year, month, day] = match;
          }
          if (!day) {
            try {
              const parsed = new Date(dateStr);
              if (!isNaN(parsed.getTime())) {
                day = String(parsed.getDate());
                month = String(parsed.getMonth() + 1);
                year = String(parsed.getFullYear());
              }
            } catch (e) { }
          }
        }
        if (day && month && year) {
          let formattedDate = inputType === 'date' ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
          element.value = formattedDate;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          element.dispatchEvent(new Event('blur', { bubbles: true }));
          if (isGoogleForms && element.blur) element.blur();
          return { success: true };
        }
        return { success: false, error: 'Invalid date' };
      } else {
        if (!isGoogleForms && element.focus) element.focus();
        if (tagName === 'input' || tagName === 'textarea') {
          element.value = field.suggested_value;
        } else {
          element.textContent = field.suggested_value;
        }
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
        element.dispatchEvent(new Event('blur', { bubbles: true }));
        if (isGoogleForms && element.blur) element.blur();
        return { success: true };
      }
    } catch (error) {
      console.error('Error in fillElement:', error);
      return { success: false, error: error.message };
    }
  }

  async function fillCustomDropdown(element, field) {
    return new Promise((resolve) => {
      try {
        const clickableArea = element.querySelector('.value-area') || element.querySelector('[tabindex="0"]') || element;
        if (!clickableArea) { resolve({ success: false }); return; }
        clickableArea.click();
        setTimeout(() => {
          const dropList = element.querySelector('.drop-list') || element.querySelector('.dropdown-menu') || document.querySelector('.drop-list.active') || document.querySelector('.dropdown-menu.show');
          if (!dropList) { resolve({ success: false }); return; }
          const options = dropList.querySelectorAll('li, .option-item, [role="option"]');
          if (options.length === 0) { clickableArea.click(); resolve({ success: false }); return; }

          let matchingOption = null;
          const searchValue = String(field.suggested_value).toLowerCase().trim();
          for (let opt of options) {
            const text = opt.textContent.trim().toLowerCase();
            const value = (opt.getAttribute('data-value') || opt.getAttribute('value') || '').toLowerCase();
            if (text === searchValue || value === searchValue || text.includes(searchValue) || searchValue.includes(text)) {
              matchingOption = opt;
              break;
            }
          }
          if (matchingOption) {
            matchingOption.click();
            setTimeout(() => {
              element.dispatchEvent(new Event('change', { bubbles: true }));
              resolve({ success: true });
            }, 100);
          } else {
            clickableArea.click();
            resolve({ success: false });
          }
        }, 300);
      } catch (error) {
        resolve({ success: false, error: error.message });
      }
    });
  }

  function highlightElement(element) {
    const originalOutline = element.style.outline;
    const originalTransition = element.style.transition;
    element.style.transition = 'outline 0.3s ease';
    element.style.outline = '3px solid #34a853';
    setTimeout(() => {
      element.style.outline = originalOutline;
      setTimeout(() => {
        element.style.transition = originalTransition;
      }, 300);
    }, 1000);
  }

})();
