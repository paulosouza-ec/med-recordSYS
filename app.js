(() => {
  const input = document.getElementById("pdf-input");
  const dropZone = document.getElementById("drop-zone");
  const uploadTitle = document.getElementById("upload-title");
  const uploadSubtitle = document.getElementById("upload-subtitle");
  const documentStatus = document.getElementById("document-status");
  const documentName = document.getElementById("document-name");
  const fieldCount = document.getElementById("field-count");
  const fieldsSection = document.getElementById("fields-section");
  const fieldsForm = document.getElementById("fields-form");
  const detectionNote = document.getElementById("detection-note");
  const errorMessage = document.getElementById("error-message");
  const generateButton = document.getElementById("generate-button");
  const removeFileButton = document.getElementById("remove-file");
  const measurementContext = document.createElement("canvas").getContext("2d");
  const authSection = document.getElementById("auth-section");
  const appShell = document.getElementById("app-shell");
  const authForm = document.getElementById("auth-form");
  const authEmail = document.getElementById("auth-email");
  const authPassword = document.getElementById("auth-password");
  const authSubmit = document.getElementById("auth-submit");
  const authError = document.getElementById("auth-error");
  const authHelp = document.getElementById("auth-help");
  const loginTab = document.getElementById("login-tab");
  const registerTab = document.getElementById("register-tab");
  const googleAuthButton = document.getElementById("google-auth-button");
  const googleAuthNote = document.getElementById("google-auth-note");
  const accountEmail = document.getElementById("account-email");
  const logoutButton = document.getElementById("logout-button");
  const documentsSearch = document.getElementById("documents-search");
  const documentsList = document.getElementById("documents-list");
  const documentsEmpty = document.getElementById("documents-empty");
  const documentsError = document.getElementById("documents-error");
  const savedCount = document.getElementById("saved-count");
  const operationStatus = document.getElementById("operation-status");

  let originalBytes = null;
  let currentFileName = "";
  let formFields = [];
  let overlayFields = [];
  let detectedMode = "";
  let authMode = "login";
  let savedDocuments = [];

  async function apiRequest(url, options = {}) {
    let response;
    try {
      response = await fetch(url, { credentials: "same-origin", ...options });
    } catch {
      throw new Error("Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.");
    }
    if (!response.ok) {
      let message = "Não foi possível concluir a solicitação.";
      try {
        const body = await response.json();
        if (body && typeof body.error === "string") message = body.error;
      } catch {
        // Keep the standard error when the server does not return JSON.
      }
      if (response.status === 401 && !url.startsWith("/api/auth/")) showSignedOut();
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    if (response.status === 204) return null;
    return response.json();
  }

  function showSignedOut(message = "") {
    authSection.hidden = false;
    appShell.hidden = true;
    accountEmail.hidden = true;
    logoutButton.hidden = true;
    savedDocuments = [];
    documentsList.replaceChildren();
    setAuthMode("login");
    if (message) {
      authError.textContent = message;
      authError.hidden = false;
    }
  }

  function showSignedIn(user) {
    authError.hidden = true;
    authSection.hidden = true;
    appShell.hidden = false;
    accountEmail.textContent = user.email;
    accountEmail.hidden = false;
    logoutButton.hidden = false;
    loadDocuments();
  }

  function setAuthMode(mode) {
    authMode = mode;
    const registering = mode === "register";
    loginTab.classList.toggle("active", !registering);
    loginTab.setAttribute("aria-pressed", String(!registering));
    registerTab.classList.toggle("active", registering);
    registerTab.setAttribute("aria-pressed", String(registering));
    authSubmit.textContent = registering ? "Criar conta" : "Entrar";
    authPassword.autocomplete = registering ? "new-password" : "current-password";
    authPassword.minLength = registering ? 12 : 1;
    authHelp.textContent = registering
      ? "A senha deve ter pelo menos 12 caracteres."
      : "Use sua senha para entrar.";
    authError.hidden = true;
  }

  async function initializeGoogleAuth() {
    try {
      const { googleClientId } = await apiRequest("/api/auth/config");
      if (!googleClientId) {
        googleAuthNote.textContent = "O acesso com Google será habilitado após a configuração do serviço.";
        googleAuthNote.hidden = false;
        return;
      }

      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (!window.google || !window.google.accounts || !window.google.accounts.id) {
          googleAuthNote.textContent = "Não foi possível carregar o acesso com Google.";
          googleAuthNote.hidden = false;
          return;
        }
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async ({ credential }) => {
            googleAuthButton.setAttribute("aria-busy", "true");
            authError.hidden = true;
            try {
              const result = await apiRequest("/api/auth/google", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ credential })
              });
              showSignedIn(result.user);
            } catch (error) {
              authError.textContent = error.message;
              authError.hidden = false;
            } finally {
              googleAuthButton.removeAttribute("aria-busy");
            }
          }
        });
        window.google.accounts.id.renderButton(googleAuthButton, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width: 250
        });
        googleAuthButton.hidden = false;
      };
      script.onerror = () => {
        googleAuthNote.textContent = "Não foi possível carregar o acesso com Google.";
        googleAuthNote.hidden = false;
      };
      document.head.append(script);
    } catch (error) {
      googleAuthNote.textContent = error.message;
      googleAuthNote.hidden = false;
    }
  }

  function renderDocuments() {
    const query = documentsSearch.value.trim().toLocaleLowerCase("pt-BR");
    const matches = savedDocuments.filter((document) =>
      document.name.toLocaleLowerCase("pt-BR").includes(query)
    );
    documentsList.replaceChildren();
    savedCount.textContent = `${savedDocuments.length} ${savedDocuments.length === 1 ? "PDF" : "PDFs"}`;
    documentsEmpty.hidden = savedDocuments.length > 0;
    if (savedDocuments.length > 0 && matches.length === 0) {
      documentsEmpty.textContent = "Nenhum documento corresponde à busca.";
      documentsEmpty.hidden = false;
    } else if (savedDocuments.length === 0) {
      documentsEmpty.textContent = "Nenhum PDF salvo ainda. Gere um documento para adicioná-lo à sua biblioteca.";
    }

    for (const item of matches) {
      const row = document.createElement("article");
      row.className = "document-item";
      const details = document.createElement("div");
      details.className = "document-details";
      const name = document.createElement("strong");
      name.textContent = item.name;
      const info = document.createElement("span");
      const date = new Date(item.createdAt).toLocaleDateString("pt-BR");
      info.textContent = `${date} · ${item.fieldCount} ${item.fieldCount === 1 ? "campo" : "campos"}`;
      details.append(name, info);

      const actions = document.createElement("div");
      actions.className = "document-actions";
      const downloadButton = document.createElement("button");
      downloadButton.className = "document-action";
      downloadButton.type = "button";
      downloadButton.textContent = "Baixar";
      downloadButton.addEventListener("click", () => downloadDocument(item));
      const deleteButton = document.createElement("button");
      deleteButton.className = "document-action delete-action";
      deleteButton.type = "button";
      deleteButton.textContent = "Excluir";
      deleteButton.addEventListener("click", () => deleteDocument(item));
      actions.append(downloadButton, deleteButton);
      row.append(details, actions);
      documentsList.append(row);
    }
  }

  async function loadDocuments() {
    documentsError.hidden = true;
    try {
      const result = await apiRequest("/api/documents");
      savedDocuments = result.documents;
      renderDocuments();
    } catch (error) {
      documentsError.textContent = error.message;
      documentsError.hidden = false;
    }
  }

  async function downloadDocument(document) {
    documentsError.hidden = true;
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(document.id)}/download`, {
        credentials: "same-origin"
      });
      if (!response.ok) {
        let message = "Não foi possível baixar o documento.";
        try {
          const body = await response.json();
          if (body && typeof body.error === "string") message = body.error;
        } catch {
          // Keep the standard error when the server does not return JSON.
        }
        if (response.status === 401) showSignedOut();
        throw new Error(message);
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = document.name;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      documentsError.textContent = error.message;
      documentsError.hidden = false;
    }
  }

  async function deleteDocument(document) {
    if (!window.confirm(`Excluir permanentemente "${document.name}"?`)) return;
    documentsError.hidden = true;
    try {
      await apiRequest(`/api/documents/${encodeURIComponent(document.id)}`, { method: "DELETE" });
      savedDocuments = savedDocuments.filter((item) => item.id !== document.id);
      renderDocuments();
    } catch (error) {
      documentsError.textContent = error.message;
      documentsError.hidden = false;
    }
  }

  function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
  }

  function clearError() {
    errorMessage.textContent = "";
    errorMessage.hidden = true;
  }

  function normalize(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ")
      .replace(/\b\d+\b/g, "").replace(/\s+/g, " ").trim();
  }

  function prettyLabel(name) {
    const tail = name.split(/[./]/).pop().replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ").replace(/\b\d+\b/g, "").trim();
    return tail ? tail.charAt(0).toLocaleUpperCase("pt-BR") + tail.slice(1) : name;
  }

  function fieldType(field) {
    const lib = window.PDFLib;
    if (field instanceof lib.PDFTextField) return "text";
    if (field instanceof lib.PDFCheckBox) return "checkbox";
    if (field instanceof lib.PDFDropdown) return "dropdown";
    if (field instanceof lib.PDFRadioGroup) return "radio";
    return "unsupported";
  }

  function addFieldControl(group, options) {
    const wrapper = document.createElement("div");
    wrapper.className = "field-group";
    if (options.fullWidth) wrapper.classList.add("full-width");
    const id = `field-${fieldsForm.children.length}`;
    let control;

    if (options.type === "multicheck") {
      const title = document.createElement("span");
      title.className = "field-label";
      title.textContent = options.label;
      const choices = document.createElement("div");
      choices.className = "choice-list";
      group.controls = [];
      for (const choice of options.choices) {
        const choiceId = `${id}-${normalize(choice.value).replace(/\s+/g, "-")}`;
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.id = choiceId;
        checkbox.value = choice.value;
        const label = document.createElement("label");
        label.className = "choice-item";
        label.htmlFor = choiceId;
        label.append(checkbox, document.createTextNode(choice.label));
        choices.append(label);
        group.controls.push(checkbox);
        checkbox.addEventListener("change", () => { group.dirty = true; });
      }
      wrapper.append(title, choices);
    } else {
      const label = document.createElement("label");
      label.htmlFor = id;
      label.textContent = options.label;
      control = options.type === "checkbox" ? document.createElement("input")
        : ["dropdown", "radio", "select"].includes(options.type) ? document.createElement("select")
          : document.createElement("input");
      if (options.type === "checkbox") {
        control.type = "checkbox";
        control.id = id;
        label.className = "checkbox-field";
        label.append(control, document.createTextNode(options.label));
        wrapper.append(label);
      } else {
        control.id = id;
        if (control.tagName === "INPUT") {
          control.type = options.type || "text";
          control.placeholder = options.placeholder || "Digite aqui";
          if (options.initialValue !== undefined) control.value = options.initialValue;
        } else {
          const empty = document.createElement("option");
          empty.value = "";
          empty.textContent = "Selecione";
          control.append(empty);
          for (const choice of options.choices || []) {
            const option = document.createElement("option");
            option.value = typeof choice === "string" ? choice : choice.value;
            option.textContent = typeof choice === "string" ? choice : (choice.display || choice.label);
            control.append(option);
          }
          if (options.initialValue) control.value = options.initialValue;
        }
        wrapper.append(label, control);
      }
    }

    fieldsForm.append(wrapper);
    group.control = control;
    if (control) {
      control.addEventListener("input", () => { group.dirty = true; });
      control.addEventListener("change", () => { group.dirty = true; });
    }
  }

  function getStandardFont(position) {
    const family = (position.fontFamily || "").toLowerCase();
    const sourceName = (position.sourceFontName || "").toLowerCase();
    const base = family.includes("mono") ? "Courier"
      : family.includes("serif") && !family.includes("sans") ? "TimesRoman" : "Helvetica";
    const bold = /bold|black|demi|semibold/.test(sourceName);
    const italic = /italic|oblique/.test(sourceName);
    const italicSuffix = base === "TimesRoman" ? "Italic" : "Oblique";
    const variant = `${base}${bold ? "Bold" : ""}${italic ? italicSuffix : ""}`;
    return window.PDFLib.StandardFonts[variant];
  }

  function decodeUnicodeHex(hex) {
    let value = "";
    for (let index = 0; index < hex.length; index += 4) {
      value += String.fromCharCode(parseInt(hex.slice(index, index + 4), 16));
    }
    return value;
  }

  function parseToUnicodeCMap(cmap) {
    const glyphs = Object.create(null);
    const addMapping = (source, destination) => {
      const character = decodeUnicodeHex(destination);
      if (character && !Object.prototype.hasOwnProperty.call(glyphs, character)) {
        glyphs[character] = source.toUpperCase();
      }
    };

    for (const block of cmap.matchAll(/\d+\s+beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const pair of block[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
        addMapping(pair[1], pair[2]);
      }
    }
    for (const block of cmap.matchAll(/\d+\s+beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const range of block[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(<([0-9a-f]+)>|\[([^\]]*)\])/gi)) {
        const first = parseInt(range[1], 16);
        const last = parseInt(range[2], 16);
        const sourceWidth = range[1].length;
        if (range[5] !== undefined) {
          const destinations = Array.from(range[5].matchAll(/<([0-9a-f]+)>/gi));
          destinations.forEach((destination, offset) => {
            if (first + offset <= last) {
              addMapping((first + offset).toString(16).padStart(sourceWidth, "0"), destination[1]);
            }
          });
        } else {
          const destinationStart = parseInt(range[4], 16);
          for (let code = first; code <= last; code += 1) {
            addMapping(code.toString(16).padStart(sourceWidth, "0"),
              (destinationStart + code - first).toString(16).padStart(range[4].length, "0"));
          }
        }
      }
    }
    return glyphs;
  }

  function normalizeFontIdentity(name) {
    return (name || "").replace(/^[A-Z]{6}\+/i, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function getPageFontResources(pdfDoc, pageIndex) {
    const page = pdfDoc.getPages()[pageIndex];
    const resources = page.node.Resources();
    const fontDictionary = resources.lookup(window.PDFLib.PDFName.of("Font"), window.PDFLib.PDFDict);
    if (!fontDictionary) return [];

    return fontDictionary.entries().map(([resourceName, reference]) => {
      const font = pdfDoc.context.lookup(reference, window.PDFLib.PDFDict);
      const baseFont = font.get(window.PDFLib.PDFName.of("BaseFont"));
      const unicodeReference = font.get(window.PDFLib.PDFName.of("ToUnicode"));
      if (!baseFont || !unicodeReference) return null;
      const unicodeStream = pdfDoc.context.lookup(unicodeReference);
      const cmapBytes = window.PDFLib.decodePDFRawStream(unicodeStream).decode();
      const cmap = new TextDecoder("latin1").decode(cmapBytes);
      return {
        name: resourceName.decodeText(),
        baseFont: baseFont.decodeText(),
        glyphs: parseToUnicodeCMap(cmap)
      };
    }).filter(Boolean);
  }

  function encodeWithSourceFont(text, position) {
    if (!position.sourceFontResourceName || !position.sourceGlyphs) return null;
    let encoded = "";
    for (const character of text) {
      const code = position.sourceGlyphs[character];
      if (!code) return null;
      encoded += code;
    }
    return encoded;
  }

  async function drawOverlayText(pdfDoc, position, text, fontCache, coordinates) {
    const sourceText = encodeWithSourceFont(text, position);
    if (sourceText) {
      position.page.pushOperators(
        window.PDFLib.beginText(),
        window.PDFLib.setFontAndSize(
          window.PDFLib.PDFName.of(position.sourceFontResourceName),
          position.fontSize
        ),
        window.PDFLib.setTextMatrix(1, 0, 0, 1, Math.max(coordinates.x, 0), Math.max(coordinates.y, 0)),
        window.PDFLib.setFillingRgbColor(0.24, 0.24, 0.24),
        window.PDFLib.showText(window.PDFLib.PDFHexString.of(sourceText)),
        window.PDFLib.endText()
      );
      return;
    }

    const fontName = getStandardFont(position);
    let font = fontCache.get(fontName);
    if (!font) {
      font = await pdfDoc.embedFont(fontName);
      fontCache.set(fontName, font);
    }
    position.page.drawText(text, {
      x: Math.max(coordinates.x, 0),
      y: Math.max(coordinates.y, 0),
      size: position.fontSize,
      font,
      maxWidth: Math.max(position.maxWidth, 20),
      color: window.PDFLib.rgb(0.12, 0.19, 0.16)
    });
  }

  async function setFieldMetadata(fields, type, pdfDoc) {
    const fontCache = new Map();
    for (const field of fields) {
      if (!field.dirty && type === "acroform") continue;
      if (type === "acroform") {
        for (const pdfField of field.members) {
          if (field.type === "text") pdfField.setText(field.control.value);
          else if (field.type === "checkbox") {
            field.control.checked ? pdfField.check() : pdfField.uncheck();
          } else if ((field.type === "dropdown" || field.type === "radio") && field.control.value) {
            pdfField.select(field.control.value);
          }
        }
      } else if (type === "overlay") {
        if (field.type === "multicheck") {
          const selected = field.controls.filter((control) => control.checked).map((control) => control.value);
          if (!selected.length) continue;
          for (const position of field.positions) {
            const unmarked = [];
            for (const value of selected) {
              const marker = position.markers && position.markers[value];
              if (marker) await drawOverlayText(pdfDoc, position, "X", fontCache, marker);
              else unmarked.push(value);
            }
            if (unmarked.length) {
              await drawOverlayText(pdfDoc, position, unmarked.join(", "), fontCache, {
                x: position.x,
                y: position.y
              });
            }
          }
        } else if (field.type === "select") {
          const value = field.control.value;
          if (!value) continue;
          for (const position of field.positions) {
            const marker = position.markers && position.markers[value];
            if (marker) await drawOverlayText(pdfDoc, position, "X", fontCache, marker);
            else await drawOverlayText(pdfDoc, position, value, fontCache, { x: position.x, y: position.y });
          }
        } else if (field.control.value.trim()) {
          const value = field.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(field.control.value)
            ? field.control.value.split("-").reverse().join("/")
            : field.control.value.trim();
          for (const position of field.positions) {
            await drawOverlayText(pdfDoc, position, value, fontCache, {
              x: position.x,
              y: position.y
            });
          }
        }
      }
    }
  }

  function getDocumentFields() {
    const groups = detectedMode === "acroform" ? formFields : overlayFields;
    return groups.map((group) => {
      let value = "";
      if (group.type === "multicheck") {
        value = group.controls.filter((control) => control.checked).map((control) => control.value).join(", ");
      } else if (group.type === "checkbox") {
        value = group.control.checked ? "Sim" : "Não";
      } else if (group.control) {
        value = group.control.value.trim();
      }
      return { label: group.label, value };
    });
  }

  async function saveGeneratedDocument(bytes, name) {
    const data = new FormData();
    data.append("pdf", new Blob([bytes], { type: "application/pdf" }), name);
    data.append("metadata", JSON.stringify({ name, fields: getDocumentFields() }));
    await apiRequest("/api/documents", { method: "POST", body: data });
  }

  function downloadBytes(bytes, name) {
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderAcroFields(pdfDoc) {
    const groups = new Map();
    const unsupported = [];

    for (const field of pdfDoc.getForm().getFields()) {
      const type = fieldType(field);
      const name = field.getName();
      if (type === "unsupported") {
        unsupported.push(prettyLabel(name));
        continue;
      }
      const key = `${type}:${normalize(name)}`;
      let group = groups.get(key);
      if (!group) {
        group = { label: prettyLabel(name), type, options: { field, choices: [] }, members: [], memberNames: [] };
        groups.set(key, group);
      }
      group.members.push(field);
      group.memberNames.push(name);
      if (type === "dropdown" || type === "radio") {
        group.options.choices = field.getOptions();
      }
      group.options.field = field;
    }

    for (const group of groups.values()) {
      addFieldControl(group, {
        label: group.label,
        type: group.type,
        choices: group.options.choices || [],
        initialValue: group.type === "text" ? group.options.field.getText()
          : group.type === "checkbox" ? undefined
            : group.type === "dropdown" ? (group.options.field.getSelected()[0] || "")
              : group.options.field.getSelected(),
        fullWidth: group.type === "checkbox"
      });
      if (group.type === "checkbox") {
        group.control.checked = group.members.some((field) => field.isChecked());
      }
      formFields.push(group);
    }
    return { count: groups.size, unsupported };
  }

  function getPrefixWidth(item, text, end, fontSize, style) {
    measurementContext.font = `${style.fontWeight || "400"} ${fontSize}px ${style.fontFamily || "sans-serif"}`;
    const fullWidth = measurementContext.measureText(text).width;
    const prefixWidth = measurementContext.measureText(text.slice(0, end)).width;
    return item.width * (fullWidth > 0 ? prefixWidth / fullWidth : end / text.length);
  }

  function findColonLabels(text) {
    const labels = [];
    const colons = Array.from(text.matchAll(/[:：]/g));
    let previousColon = -1;

    for (let index = 0; index < colons.length; index += 1) {
      const colon = colons[index];
      let rawLabel = text.slice(previousColon + 1, colon.index);
      rawLabel = rawLabel.split(/_{2,}|\.{3,}|\s{3,}/).pop();
      const label = rawLabel.replace(/^[\s,;|]+|[\s,;|]+$/g, "").trim();
      const nextColon = colons[index + 1];
      const suffix = text.slice(colon.index + 1, nextColon ? nextColon.index : text.length);
      const looksLikeBlank = /^[\s_\-.]*$/.test(suffix);
      const looksLikeOptions = /^\s*(?:\[\s*\].*)$/.test(suffix);
      const looksLikeDateSlots = /^\s*(?:\/[\s/]*)+$/.test(suffix);

      if (label && !/[\[\]]/.test(label) && label.length <= 110 && /[a-zà-öø-ÿ]/i.test(label)
        && (looksLikeBlank || looksLikeOptions || looksLikeDateSlots)) {
        labels.push({ label, end: colon.index + 1 });
      }
      previousColon = colon.index;
    }

    return labels;
  }

  function findChoiceMarkers(item, textItems, labelEndX) {
    const sameLine = textItems.filter((other) =>
      other.pageIndex === item.pageIndex
      && Math.abs(other.transform[5] - item.transform[5]) < 0.3
    ).sort((a, b) => a.transform[4] - b.transform[4]);
    const nextLabelX = sameLine
      .filter((other) => other.transform[4] > item.transform[4]
        && other.str.trim() !== item.str.trim()
        && /[:：]\s*$/.test(other.str.trim()))
      .reduce((closest, other) => Math.min(closest, other.transform[4]), Number.POSITIVE_INFINITY);
    const brackets = sameLine.filter((other) =>
      other.transform[4] >= labelEndX
      && other.transform[4] < nextLabelX
      && other.str.trim() === "["
    );
    const markers = {};
    const choices = [];

    for (let index = 0; index < brackets.length; index += 1) {
      const bracket = brackets[index];
      const nextBracketX = brackets[index + 1]
        ? brackets[index + 1].transform[4] : Number.POSITIVE_INFINITY;
      const optionText = sameLine
        .filter((other) => other.transform[4] >= bracket.transform[4] + bracket.width
          && other.transform[4] < nextBracketX)
        .map((other) => other.str).join("").replace(/\s+/g, " ").trim();
      const label = optionText.replace(/^\s*\]\s*/, "").replace(/[:：]\s*$/, "").trim();
      if (label) {
        const key = normalize(label);
        const display = key === "m" ? "Masculino" : key === "f" ? "Feminino" : label;
        if (!choices.some((choice) => normalize(choice.value) === key)) {
          choices.push({ value: label, label, display });
        }
        const size = Math.hypot(bracket.transform[0], bracket.transform[1]) || item.height;
        markers[label] = {
          x: bracket.transform[4] + bracket.width + size * 0.4,
          y: bracket.transform[5]
        };
      }
    }
    return { markers, choices };
  }

  function findFlatFormFields(textItems, pages, fontStyles) {
    const groups = new Map();
    for (const item of textItems) {
      const text = item.str;
      if (!text) continue;
      for (const candidate of findColonLabels(text)) {
        const page = pages[item.pageIndex];
        const fontSize = Math.hypot(item.transform[0], item.transform[1]) || item.height || 10;
        const style = fontStyles[item.fontName] || {};
        const x = item.transform[4] + getPrefixWidth(item, text, candidate.end, fontSize, style) + fontSize * 0.25;
        const y = item.transform[5];
        const position = {
          page,
          pageIndex: item.pageIndex,
          x,
          y,
          maxWidth: Math.max(20, page.getWidth() - x - 16),
          fontSize,
          fontFamily: style.fontFamily || "sans-serif",
          sourceFontName: item.sourceFontName || item.fontName,
          sourceFontResourceName: item.sourceFontResourceName,
          sourceGlyphs: item.sourceGlyphs
        };
        const optionData = findChoiceMarkers(item, textItems, item.transform[4] + getPrefixWidth(item, text, candidate.end, fontSize, style));
        position.markers = optionData.markers;
        const choices = optionData.choices;
        const singleChoiceValues = new Set(["m", "f", "masculino", "feminino", "sim", "nao", "yes", "no"]);
        const isSingleChoice = choices.length === 2
          && choices.every((choice) => singleChoiceValues.has(normalize(choice.value)));
        const type = choices.length ? (isSingleChoice ? "select" : "multicheck")
          : /\b(data|nascimento)\b/i.test(normalize(candidate.label)) ? "date" : "text";
        const label = candidate.label.charAt(0).toLocaleUpperCase("pt-BR") + candidate.label.slice(1);
        const key = normalize(label);
        let group = groups.get(key);
        if (!group) {
          group = {
            id: `detected-${groups.size}`,
            label,
            type,
            positions: [],
            choices: [],
            fullWidth: label.length > 32 || type === "multicheck"
          };
          groups.set(key, group);
        }
        for (const choice of choices) {
          if (!group.choices.some((existing) => normalize(existing.value) === normalize(choice.value))) {
            group.choices.push(choice);
          }
        }
        group.positions.push(position);
      }
    }

    for (const group of groups.values()) {
      addFieldControl(group, {
        label: group.label,
        type: group.type,
        choices: group.choices,
        fullWidth: group.fullWidth
      });
      overlayFields.push(group);
    }
    return groups.size;
  }

  async function loadPdf(file) {
    clearError();
    if (!file || (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf")) {
      showError("Selecione um arquivo PDF para continuar.");
      return;
    }
    if (!window.PDFLib || !window.pdfjsLib) {
      showError("Não foi possível carregar as ferramentas de PDF. Verifique sua conexão e atualize a página.");
      return;
    }

    resetForm();
    originalBytes = new Uint8Array(await file.arrayBuffer());
    currentFileName = file.name;
    let pdfDoc;
    try {
      pdfDoc = await window.PDFLib.PDFDocument.load(originalBytes);
    } catch (error) {
      originalBytes = null;
      showError("Este PDF não pôde ser aberto. O arquivo pode estar protegido por senha ou corrompido.");
      return;
    }
    documentName.textContent = file.name;
    documentStatus.hidden = false;
    const acro = renderAcroFields(pdfDoc);
    if (acro.count > 0) {
      detectedMode = "acroform";
      fieldCount.textContent = `${acro.count} ${acro.count === 1 ? "campo" : "campos"} detectado${acro.count === 1 ? "" : "s"}`;
      detectionNote.textContent = "Campos do formulário PDF detectados. Campos com nomes iguais serão preenchidos juntos.";
    } else {
      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        const loadingTask = window.pdfjsLib.getDocument({ data: originalBytes.slice() });
        const pdfText = await loadingTask.promise;
        const textItems = [];
        const pages = [];
        const fontStyles = {};
        for (let pageNumber = 1; pageNumber <= pdfText.numPages; pageNumber += 1) {
          const page = await pdfText.getPage(pageNumber);
          const pageIndex = pages.push(pdfDoc.getPages()[pageNumber - 1]) - 1;
          const pageFontResources = getPageFontResources(pdfDoc, pageIndex);
          const content = await page.getTextContent();
          await page.getOperatorList();
          Object.assign(fontStyles, content.styles);
          for (const item of content.items) {
            if (typeof item.str === "string") {
              const pdfFont = item.fontName ? page.commonObjs.get(item.fontName) : null;
              const sourceFont = pageFontResources.find((font) =>
                normalizeFontIdentity(font.baseFont) === normalizeFontIdentity(pdfFont?.name)
              );
              textItems.push({
                ...item,
                pageIndex,
                sourceFontName: pdfFont?.name || item.fontName,
                sourceFontResourceName: sourceFont && sourceFont.name,
                sourceGlyphs: sourceFont && sourceFont.glyphs
              });
            }
          }
        }
        const count = findFlatFormFields(textItems, pages, fontStyles);
        if (!count) {
          resetForm();
          documentStatus.hidden = false;
          documentName.textContent = file.name;
          fieldCount.textContent = "nenhum campo reconhecido";
          showError("Não foi possível identificar campos neste arquivo. O detector procura rótulos terminados em dois-pontos e opções de seleção próximas; PDFs digitalizados ou sem rótulos podem exigir campos preenchíveis no próprio PDF.");
          return;
        }
        detectedMode = "overlay";
        fieldCount.textContent = `${count} ${count === 1 ? "campo" : "campos"} identificado${count === 1 ? "" : "s"}`;
        detectionNote.textContent = "Campos identificados automaticamente a partir dos rótulos e opções encontrados no PDF. Confira os valores e as seleções antes de gerar.";
      } catch (error) {
        resetForm();
        documentStatus.hidden = false;
        documentName.textContent = file.name;
        showError("Não foi possível analisar os campos deste PDF. Tente um documento não protegido e com texto selecionável.");
        return;
      }
    }

    if (acro.unsupported.length) {
      detectionNote.textContent += ` ${acro.unsupported.length} campo(s) de assinatura ou botão não podem ser preenchidos aqui.`;
    }
    fieldsSection.hidden = false;
    uploadTitle.textContent = "PDF carregado";
    uploadSubtitle.textContent = "Selecione outro arquivo para substituir este";
  }

  async function generatePdf() {
    clearError();
    operationStatus.hidden = true;
    if (!originalBytes || !detectedMode) {
      showError("Adicione um PDF antes de gerar o documento.");
      return;
    }
    generateButton.disabled = true;
    generateButton.textContent = "Preparando seu PDF...";
    try {
      const outputPdfDocument = await window.PDFLib.PDFDocument.load(originalBytes);
      if (detectedMode === "acroform") {
        const form = outputPdfDocument.getForm();
        const fields = formFields.map((field) => ({
          ...field,
          members: field.memberNames.map((name) => form.getField(name))
        }));
        await setFieldMetadata(fields, "acroform", outputPdfDocument);
      } else {
        const pages = outputPdfDocument.getPages();
        const fields = overlayFields.map((field) => ({
          ...field,
          positions: field.positions.map((position) => ({
            ...position,
            page: pages[position.pageIndex]
          }))
        }));
        await setFieldMetadata(fields, "overlay", outputPdfDocument);
      }
      const bytes = await outputPdfDocument.save();
      const outputName = `${currentFileName.replace(/\.pdf$/i, "")}-preenchido.pdf`;
      try {
        await saveGeneratedDocument(bytes, outputName);
      } catch (error) {
        downloadBytes(bytes, outputName);
        throw new Error(`O PDF foi gerado e baixado, mas não pôde ser salvo na sua conta. ${error.message}`);
      }
      downloadBytes(bytes, outputName);
      operationStatus.textContent = "PDF salvo na sua biblioteca e baixado para o dispositivo.";
      operationStatus.hidden = false;
      await loadDocuments();
    } catch (error) {
      showError(error.message || "Não foi possível gerar o PDF. Confira os valores preenchidos e tente novamente.");
    } finally {
      generateButton.disabled = false;
      generateButton.innerHTML = 'Gerar PDF preenchido <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
  }

  function resetForm() {
    originalBytes = null;
    currentFileName = "";
    detectedMode = "";
    formFields = [];
    overlayFields = [];
    fieldsForm.replaceChildren();
    fieldsSection.hidden = true;
    documentStatus.hidden = true;
    operationStatus.hidden = true;
    uploadTitle.textContent = "Arraste o PDF para cá";
    uploadSubtitle.innerHTML = 'ou <span>escolha um arquivo</span> no seu dispositivo';
    fieldCount.textContent = "";
    clearError();
  }

  loginTab.addEventListener("click", () => setAuthMode("login"));
  registerTab.addEventListener("click", () => setAuthMode("register"));
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authError.hidden = true;
    authSubmit.disabled = true;
    authSubmit.textContent = authMode === "register" ? "Criando conta..." : "Entrando...";
    try {
      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const result = await apiRequest(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authEmail.value, password: authPassword.value })
      });
      authForm.reset();
      showSignedIn(result.user);
    } catch (error) {
      authError.textContent = error.message;
      authError.hidden = false;
    } finally {
      authSubmit.disabled = false;
      authSubmit.textContent = authMode === "register" ? "Criar conta" : "Entrar";
    }
  });
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      showSignedOut();
      authForm.reset();
    } catch (error) {
      documentsError.textContent = error.message;
      documentsError.hidden = false;
    } finally {
      logoutButton.disabled = false;
    }
  });
  documentsSearch.addEventListener("input", renderDocuments);

  apiRequest("/api/auth/me")
    .then((result) => showSignedIn(result.user))
    .catch((error) => {
      showSignedOut(error.status === 401 ? "" : error.message);
    });
  initializeGoogleAuth();

  input.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) loadPdf(file).catch(() => showError("O arquivo não pôde ser lido. Tente selecioná-lo novamente."));
    input.value = "";
  });

  for (const eventName of ["dragenter", "dragover"]) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add("dragging");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.remove("dragging");
    });
  }
  dropZone.addEventListener("drop", (event) => {
    const file = event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) loadPdf(file).catch(() => showError("O arquivo não pôde ser lido. Tente selecioná-lo novamente."));
  });
  dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });
  removeFileButton.addEventListener("click", resetForm);
  generateButton.addEventListener("click", generatePdf);
})();
