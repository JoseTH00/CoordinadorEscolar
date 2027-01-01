(function () {
  'use strict';

  const STORAGE_KEY = 'coordinador-escolar-preferences-v1';
  const DB_NAME = 'coordinador-escolar-preferences';
  const DB_STORE = 'assets';
  const DB_KEY = 'institution-logo';
  const ORIGINAL_LOGO = 'logo.png';
  const ORIGINAL_NAME = 'Coordinador Escolar';

  const themes = {
    original: { bg: '#F3F5F7', text: '#17365D', accent: '#16866A' },
    azul: { bg: '#F2F6FA', text: '#17324D', accent: '#1769AA' },
    violeta: { bg: '#F7F3FA', text: '#34233B', accent: '#704B86' },
    arena: { bg: '#FBF7EF', text: '#3D3024', accent: '#9A5A20' },
    oscuro: { bg: '#0E1722', text: '#F3F7FB', accent: '#54D1A8' }
  };
  const defaultHeaderColors = {
    original: '#17365D',
    azul: '#17365D',
    violeta: '#34233B',
    arena: '#3D3024',
    oscuro: '#10263D'
  };

  const defaults = {
    institutionName: '',
    theme: 'original',
    colors: { ...themes.original },
    headerColor: defaultHeaderColors.original,
    customColors: { ...themes.original },
    customHeaderColor: defaultHeaderColors.original,
    textSize: 'normal',
    controlSize: 'normal',
    spacing: 'normal',
    contrast: 'normal'
  };

  let preferences = loadPreferences();
  let pendingLogo = null;
  const MAX_LOGO_SOURCE_SIZE = 15 * 1024 * 1024;
  const LOGO_OUTPUT_SIZE = 512;

  function loadPreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return cloneDefaults();
      const merged = cloneDefaults();
      merged.institutionName = typeof saved.institutionName === 'string'
        ? saved.institutionName.slice(0, 80) : '';
      merged.theme = Object.prototype.hasOwnProperty.call(themes, saved.theme) || saved.theme === 'custom'
        ? saved.theme : 'original';
      if (saved.theme === 'original') {
        merged.colors = { ...themes.original };
      }
      merged.colors = {
        bg: validHex(saved.colors && saved.colors.bg) ? saved.colors.bg : themes.original.bg,
        text: validHex(saved.colors && saved.colors.text) ? saved.colors.text : themes.original.text,
        accent: validHex(saved.colors && saved.colors.accent) ? saved.colors.accent : themes.original.accent
      };
      if (saved.theme === 'original') merged.colors = { ...themes.original };
      merged.headerColor = validHex(saved.headerColor)
        ? saved.headerColor
        : (defaultHeaderColors[merged.theme] || defaultHeaderColors.original);
      merged.customColors = {
        bg: validHex(saved.customColors && saved.customColors.bg)
          ? saved.customColors.bg : themes.original.bg,
        text: validHex(saved.customColors && saved.customColors.text)
          ? saved.customColors.text : themes.original.text,
        accent: validHex(saved.customColors && saved.customColors.accent)
          ? saved.customColors.accent : themes.original.accent
      };
      merged.customHeaderColor = validHex(saved.customHeaderColor)
        ? saved.customHeaderColor : defaultHeaderColors.original;
      if (merged.theme === 'custom') {
        merged.colors = { ...merged.customColors };
        merged.headerColor = merged.customHeaderColor;
      }
      ['textSize', 'controlSize', 'spacing', 'contrast'].forEach(key => {
        if (saved[key] != null) merged[key] = saved[key];
      });
      if (!['normal', 'grande', 'muy-grande'].includes(merged.textSize)) merged.textSize = 'normal';
      if (!['normal', 'grande', 'muy-grande'].includes(merged.controlSize)) merged.controlSize = 'normal';
      if (!['normal', 'amplio'].includes(merged.spacing)) merged.spacing = 'normal';
      if (!['normal', 'alto'].includes(merged.contrast)) merged.contrast = 'normal';
      if (merged.theme === 'custom' && !validCustomColors(merged.colors)) {
        merged.theme = 'original';
        merged.colors = { ...themes.original };
        merged.headerColor = defaultHeaderColors.original;
      }
      return merged;
    } catch (_) {
      return cloneDefaults();
    }
  }

  function cloneDefaults() {
    return {
      ...defaults,
      colors: { ...defaults.colors }
    };
  }

  function savePreferences() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch (error) {
      setStatus('No se pudieron guardar las preferencias en este navegador.', 'bad');
      console.warn('No se pudieron guardar las preferencias', error);
    }
  }

  function validHex(value) {
    return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
  }

  function rgb(hex) {
    return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  }

  function luminance(hex) {
    const channels = rgb(hex).map(value => {
      const channel = value / 255;
      return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function contrastRatio(first, second) {
    const a = luminance(first);
    const b = luminance(second);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  function validCustomColors(colors) {
    return validHex(colors.bg) && validHex(colors.text) && validHex(colors.accent) &&
      contrastRatio(colors.text, colors.bg) >= 4.5 &&
      contrastRatio('#FFFFFF', colors.accent) >= 4.5;
  }

  function tint(hex, amount) {
    const channels = rgb(hex).map(value => {
      const mixed = Math.round(value + (255 - value) * amount);
      return mixed.toString(16).padStart(2, '0');
    });
    return '#' + channels.join('');
  }

  function shade(hex, amount) {
    const channels = rgb(hex).map(value => {
      const mixed = Math.round(value * (1 - amount));
      return mixed.toString(16).padStart(2, '0');
    });
    return '#' + channels.join('');
  }

  function applyPreferences() {
    const root = document.documentElement;
    root.dataset.textSize = preferences.textSize;
    root.dataset.controlSize = preferences.controlSize;
    root.dataset.spacing = preferences.spacing;
    root.dataset.contrast = preferences.contrast;
    root.dataset.theme = preferences.theme;

    const colors = preferences.contrast === 'alto'
      ? { bg: '#FFFFFF', text: '#000000', accent: '#005A32' }
      : preferences.colors;
    root.style.setProperty('--paper', colors.bg);
    root.style.setProperty('--ink', colors.text);
    root.style.setProperty('--mute', shade(colors.text, 0.28));
    root.style.setProperty('--line', tint(colors.text, 0.78));
    root.style.setProperty('--green', colors.accent);
    root.style.setProperty('--greenbg', tint(colors.accent, 0.88));
    root.style.setProperty('--white', preferences.theme === 'oscuro' && preferences.contrast !== 'alto'
      ? '#172334' : '#FFFFFF');
    root.style.setProperty('--surface', preferences.theme === 'oscuro' && preferences.contrast !== 'alto'
      ? '#172334' : '#FFFFFF');
    root.style.setProperty('--topbar', preferences.headerColor);
    root.style.setProperty('--topbar-text', '#FFFFFF');
    root.style.setProperty('--focus', preferences.theme === 'oscuro'
      ? '#54D1A8' : '#16866A');

    const name = preferences.institutionName.trim() || ORIGINAL_NAME;
    const heading = document.querySelector('.brand h1');
    if (heading) heading.textContent = name;
    document.title = name + ' · Horario sin choques';
  }

  function setStatus(message, kind) {
    const status = document.getElementById('appearance-status');
    if (!status) return;
    status.textContent = message;
    status.className = 'summary' + (kind ? ' ' + kind : '');
  }

  function syncControls() {
    document.getElementById('appearance-name').value = preferences.institutionName;
    document.getElementById('appearance-theme').value = preferences.theme;
    document.getElementById('appearance-bg').value = preferences.colors.bg;
    document.getElementById('appearance-text').value = preferences.colors.text;
    document.getElementById('appearance-accent').value = preferences.colors.accent;
    document.getElementById('appearance-header').value = preferences.headerColor;
    document.getElementById('appearance-text-size').value = preferences.textSize;
    document.getElementById('appearance-control-size').value = preferences.controlSize;
    document.getElementById('appearance-spacing').value = preferences.spacing;
    document.getElementById('appearance-contrast').value = preferences.contrast;
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB no está disponible'));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(DB_STORE)) {
          database.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function loadLogo() {
    try {
      const database = await openDatabase();
      const transaction = database.transaction(DB_STORE, 'readonly');
      const request = transaction.objectStore(DB_STORE).get(DB_KEY);
      request.onsuccess = () => {
        if (request.result instanceof Blob) {
          setCustomLogo(request.result);
        }
      };
      request.onerror = () => console.warn('No se pudo leer el logo personalizado', request.error);
    } catch (error) {
      console.warn('No se pudo abrir el almacenamiento de apariencia', error);
    }
  }

  async function saveLogo(blob) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, 'readwrite');
      transaction.objectStore(DB_STORE).put(blob, DB_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async function removeLogo() {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, 'readwrite');
      transaction.objectStore(DB_STORE).delete(DB_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  let logoObjectUrl = null;
  function setCustomLogo(blob) {
    if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl);
    logoObjectUrl = URL.createObjectURL(blob);
    const headerLogo = document.querySelector('.brand-logo');
    if (headerLogo) headerLogo.src = logoObjectUrl;
  }

  function restoreOriginalLogo() {
    if (logoObjectUrl) {
      URL.revokeObjectURL(logoObjectUrl);
      logoObjectUrl = null;
    }
    const headerLogo = document.querySelector('.brand-logo');
    if (headerLogo) headerLogo.src = ORIGINAL_LOGO;
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo leer la imagen'));
      };
      image.src = url;
    });
  }

  function canvasBlob(canvas, type) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo optimizar la imagen'));
      }, type, 0.88);
    });
  }

  async function optimizeLogo(file) {
    const image = await loadImage(file);
    const scale = Math.min(1, LOGO_OUTPUT_SIZE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la imagen');
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    try {
      return await canvasBlob(canvas, 'image/webp');
    } catch (_) {
      return canvasBlob(canvas, 'image/png');
    }
  }

  function bindControls() {
    document.getElementById('appearance-name').addEventListener('input', event => {
      preferences.institutionName = event.target.value.slice(0, 80);
      applyPreferences();
      savePreferences();
    });

    document.getElementById('appearance-theme').addEventListener('change', event => {
      preferences.theme = event.target.value;
      if (preferences.theme !== 'custom') {
        preferences.colors = { ...themes[preferences.theme] };
        preferences.headerColor = defaultHeaderColors[preferences.theme] || defaultHeaderColors.original;
        document.getElementById('appearance-bg').value = preferences.colors.bg;
        document.getElementById('appearance-text').value = preferences.colors.text;
        document.getElementById('appearance-accent').value = preferences.colors.accent;
        document.getElementById('appearance-header').value = preferences.headerColor;
      } else {
        preferences.colors = { ...preferences.customColors };
        preferences.headerColor = preferences.customHeaderColor;
        document.getElementById('appearance-bg').value = preferences.colors.bg;
        document.getElementById('appearance-text').value = preferences.colors.text;
        document.getElementById('appearance-accent').value = preferences.colors.accent;
        document.getElementById('appearance-header').value = preferences.headerColor;
      }
      applyPreferences();
      savePreferences();
      setStatus('Tema aplicado.', 'ok');
    });

    ['bg', 'text', 'accent'].forEach(key => {
      document.getElementById('appearance-' + key).addEventListener('input', event => {
        const next = { ...preferences.colors, [key]: event.target.value };
        if (!validCustomColors(next)) {
          event.target.value = preferences.colors[key];
          setStatus('Esa combinación no alcanza el contraste recomendado (4.5:1).', 'bad');
          return;
        }
        preferences.theme = 'custom';
        preferences.colors = next;
        preferences.customColors = { ...next };
        document.getElementById('appearance-theme').value = 'custom';
        applyPreferences();
        savePreferences();
        setStatus('Colores personalizados aplicados.', 'ok');
      });
    });

    document.getElementById('appearance-header').addEventListener('input', event => {
      const next = event.target.value;
      if (contrastRatio('#FFFFFF', next) < 4.5) {
        event.target.value = preferences.headerColor;
        setStatus('El color del encabezado necesita contrastar al menos 4.5:1 con el texto blanco.', 'bad');
        return;
      }
      preferences.headerColor = next;
      preferences.customHeaderColor = next;
      applyPreferences();
      savePreferences();
      setStatus('Color del encabezado aplicado.', 'ok');
    });

    const selectBindings = [
      ['text-size', 'textSize'],
      ['control-size', 'controlSize'],
      ['spacing', 'spacing'],
      ['contrast', 'contrast']
    ];
    selectBindings.forEach(([id, key]) => {
      document.getElementById('appearance-' + id).addEventListener('change', event => {
        preferences[key] = event.target.value;
        applyPreferences();
        savePreferences();
        setStatus('Preferencia de accesibilidad aplicada.', 'ok');
      });
    });

    document.getElementById('appearance-logo').addEventListener('change', async event => {
      const file = event.target.files[0];
      pendingLogo = null;
      const applyButton = document.getElementById('appearance-logo-apply');
      applyButton.disabled = true;
      if (!file) return;
      if (!file.type.startsWith('image/') || file.size > MAX_LOGO_SOURCE_SIZE) {
        setStatus('Elegí una imagen válida de hasta 15 MB.', 'bad');
        event.target.value = '';
        return;
      }

      setStatus('Ajustando la imagen automáticamente…', '');
      try {
        const optimized = await optimizeLogo(file);
        const preview = document.getElementById('appearance-logo-preview');
        if (preview._objectUrl) URL.revokeObjectURL(preview._objectUrl);
        preview._objectUrl = URL.createObjectURL(optimized);
        preview.src = preview._objectUrl;
        pendingLogo = optimized;
        applyButton.disabled = false;
        setStatus('Imagen ajustada y lista para aplicar.', 'ok');
      } catch (error) {
        setStatus('No se pudo ajustar esa imagen. Probá con otra PNG, JPG, WebP o GIF.', 'bad');
        console.warn('No se pudo optimizar el logo', error);
        event.target.value = '';
      }
    });

    document.getElementById('appearance-logo-apply').addEventListener('click', async () => {
      if (!pendingLogo) return;
      try {
        await saveLogo(pendingLogo);
        setCustomLogo(pendingLogo);
        pendingLogo = null;
        document.getElementById('appearance-logo-apply').disabled = true;
        setStatus('Logo institucional aplicado.', 'ok');
      } catch (error) {
        setStatus('No se pudo guardar el logo en este navegador.', 'bad');
        console.warn('No se pudo guardar el logo', error);
      }
    });

    document.getElementById('appearance-logo-remove').addEventListener('click', async () => {
      try {
        await removeLogo();
        restoreOriginalLogo();
        pendingLogo = null;
        const preview = document.getElementById('appearance-logo-preview');
        if (preview._objectUrl) {
          URL.revokeObjectURL(preview._objectUrl);
          preview._objectUrl = null;
        }
        document.getElementById('appearance-logo').value = '';
        preview.src = ORIGINAL_LOGO;
        document.getElementById('appearance-logo-apply').disabled = true;
        setStatus('Se restauró el logo original.', 'ok');
      } catch (error) {
        setStatus('No se pudo quitar el logo personalizado.', 'bad');
        console.warn('No se pudo quitar el logo', error);
      }
    });

    document.getElementById('appearance-reset').addEventListener('click', async () => {
      preferences = cloneDefaults();
      savePreferences();
      applyPreferences();
      syncControls();
      try {
        await removeLogo();
      } catch (error) {
        console.warn('No se pudo quitar el logo almacenado', error);
      }
      restoreOriginalLogo();
      pendingLogo = null;
      const preview = document.getElementById('appearance-logo-preview');
      if (preview._objectUrl) {
        URL.revokeObjectURL(preview._objectUrl);
        preview._objectUrl = null;
      }
      document.getElementById('appearance-logo').value = '';
      preview.src = ORIGINAL_LOGO;
      document.getElementById('appearance-logo-apply').disabled = true;
      setStatus('Se restauró la apariencia original.', 'ok');
    });
  }

  function init() {
    applyPreferences();
    syncControls();
    bindControls();
    loadLogo();
  }

  window.Preferences = { init, apply: applyPreferences };
  init();
})();
