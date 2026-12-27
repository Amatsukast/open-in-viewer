// Open in Viewer: 画像・動画・音・HTML・.blend を、VS Code の中でなく、いつものアプリで開く拡張。
//
// 画像・動画・音・.blend: package.json の customEditors で既定のエディターになる。呼ばれたらアプリを起動して、自分のタブをすぐ閉じる。
// HTML・Markdown: AI のチャットのリンクは、既定のエディターの設定を見ずにテキストエディターで開くことがある（showTextDocument）。
//   だから、テキストエディターのタブが新しく現れたのを見て、HTML はブラウザに回し、Markdown は設定のエディターで開き直す。
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const VIEW_TYPES = { image: "openInViewer.image", media: "openInViewer.video", blend: "openInViewer.blender" }; // package.json の customEditors と同じ名前
const config = () => vscode.workspace.getConfiguration("openInViewer");
const extOf = (uri) => path.posix.extname(uri.path).slice(1).toLowerCase();
const isOn = (kind, uri) => config().get(`${kind}Extensions`)[extOf(uri)] === true;

// ---- アプリで開く ----

async function openInApp(kind, uri) {
  const app = config().get(`${kind}App`).trim();
  if (app && fs.existsSync(app)) { launch(app, [uri.fsPath]); return; }
  if (app) vscode.window.showWarningMessage(`設定 openInViewer.${kind}App のアプリが見つからないので、OS の既定のアプリで開きます: ${app}`);
  // Windows の openExternal は、パスに日本語などがあると何も開かない（1.150 で確かめた）ので、エクスプローラーに渡す
  if (process.platform === "win32") launch("explorer.exe", [`"${uri.fsPath}"`], { windowsVerbatimArguments: true });
  else await vscode.env.openExternal(uri);
}

function launch(program, args, options) {
  const child = spawn(program, args, { detached: true, stdio: "ignore", ...options });
  child.on("error", (e) => vscode.window.showErrorMessage(`アプリを起動できませんでした: ${e.message}`));
  child.unref();
}

// オフの拡張子と、手元のファイルでない物（Git の前の版など）は、VS Code のふつうの開き方に回す
function builtinEditor(kind, uri) {
  const ext = extOf(uri);
  if (kind === "image") return "imagePreview.previewEditor";
  if (["mp4", "webm"].includes(ext)) return "vscode.videoPreview";
  if (["mp3", "wav", "ogg"].includes(ext)) return "vscode.audioPreview";
  return "default";
}

function registerApp(context, kind) {
  const viewType = VIEW_TYPES[kind];
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(viewType, {
    openCustomDocument: (uri) => ({ uri, dispose() {} }),
    async resolveCustomEditor({ uri }, panel) {
      // タブの用意の途中で閉じると VS Code がエラーを出すので、用意が終わってから動く
      setTimeout(async () => {
        const viewColumn = panel.viewColumn;
        try {
          if (uri.scheme === "file" && isOn(kind, uri)) await openInApp(kind, uri);
          else await vscode.commands.executeCommand("vscode.openWith", uri, builtinEditor(kind, uri), { viewColumn });
        } catch (e) {
          vscode.window.showErrorMessage(`開けませんでした: ${e.message}`);
        }
        await closeTabs((t) => t.input instanceof vscode.TabInputCustom && t.input.viewType === viewType && t.input.uri.toString() === uri.toString());
      }, 100);
    },
  }, { supportsMultipleEditorsPerDocument: true }));
}

const allTabs = () => vscode.window.tabGroups.all.flatMap((g) => g.tabs);
async function closeTabs(match) {
  const tabs = allTabs().filter(match);
  try { if (tabs.length) await vscode.window.tabGroups.close(tabs); } catch { /* もう閉じている */ }
}

// ---- テキストエディターに新しく現れたタブを見る（HTML と Markdown）----

// match に合うファイルのタブが、テキストエディターに新しく現れたら onOpen を呼ぶ。未保存の変更があるタブは触らない
function watchTextTabs(context, match, onOpen) {
  const isTarget = (t) => t.input instanceof vscode.TabInputText && t.input.uri.scheme === "file" && match(t.input.uri);
  const opened = () => new Set(allTabs().filter(isTarget).map((t) => t.input.uri.toString()));
  let known = opened();
  context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs((e) => {
    const before = known;
    known = opened();
    for (const g of vscode.window.tabGroups.all) for (const t of g.tabs)
      if (isTarget(t) && !t.isDirty && !before.has(t.input.uri.toString())) onOpen(t, g.viewColumn, e);
  }));
}

const closeTextTab = (uri) => closeTabs((t) => t.input instanceof vscode.TabInputText && t.input.uri.toString() === uri.toString() && !t.isDirty);

const RECENT = 3000; // この時間（ミリ秒）の間に自分で選んだ開き方は、変えない

function watchHtml(context) {
  const sourceRequested = new Map(); // uri → 右クリックの「ソースで開く」を選んだ時刻
  context.subscriptions.push(vscode.commands.registerCommand("openInViewer.openHtmlSource", async (uri) => {
    if (!uri) return;
    sourceRequested.set(uri.toString(), Date.now());
    await vscode.window.showTextDocument(uri, { preview: false });
  }));
  watchTextTabs(context, (uri) => /^html?$/.test(extOf(uri)) && isOn("html", uri), ({ input: { uri } }) => {
    const key = uri.toString();
    if (Date.now() - (sourceRequested.get(key) || 0) < RECENT) return;
    // 行の番号が付いたリンク（〜.html#L1-L2）は、その行を選んだ状態で開く。選ぶのはタブが開いたあとなので、少し待ってから見て、選ばれていたらソースのまま残す
    setTimeout(async () => {
      if (vscode.window.visibleTextEditors.some((e) => e.document.uri.toString() === key && !e.selection.isEmpty)) return;
      if (!allTabs().some((t) => t.input instanceof vscode.TabInputText && t.input.uri.toString() === key && !t.isDirty)) return;
      await openInApp("html", uri);
      await closeTextTab(uri);
    }, 300);
  });
}

function watchMarkdown(context) {
  const closedAt = new Map(); // uri → 設定のエディターのタブを閉じた時刻。直後にテキストエディターで開いたら、自分で切り替えたと見る
  const viewType = () => config().get("markdownEditor").trim();
  context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs((e) => {
    for (const t of e.closed) if (t.input instanceof vscode.TabInputCustom && t.input.viewType === viewType()) closedAt.set(t.input.uri.toString(), Date.now());
  }));
  watchTextTabs(context, (uri) => /^(md|markdown)$/.test(extOf(uri)), async (tab, viewColumn) => {
    const uri = tab.input.uri;
    if (!viewType() || Date.now() - (closedAt.get(uri.toString()) || 0) < RECENT) return;
    try {
      await vscode.commands.executeCommand("vscode.openWith", uri, viewType(), { viewColumn, preview: tab.isPreview });
      await closeTextTab(uri);
    } catch { /* 開き直せなければ、テキストエディターのまま残す */ }
  });
}

function activate(context) {
  for (const kind of Object.keys(VIEW_TYPES)) registerApp(context, kind);
  watchHtml(context);
  watchMarkdown(context);
}

module.exports = { activate, deactivate() {} };
