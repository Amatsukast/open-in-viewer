# Open in Viewer

VS Code で画像・動画・音・HTML・.blend を開くと、VS Code の中でなく、いつものアプリで開く拡張。エクスプローラーのクリックでも、Claude Code などの AI がチャットに出したリンクでも効く。拡張子ごとにオン・オフできる。

## 開き方

| 種類 | 拡張子 | 開くアプリの設定（空なら OS の既定のアプリ） | オン・オフの設定 |
|---|---|---|---|
| 画像 | png jpg jpeg webp gif bmp avif | `openInViewer.imageApp` | `openInViewer.imageExtensions` |
| 動画・音 | mp4 webm mov mkv avi m4v／mp3 wav ogg flac m4a opus | `openInViewer.mediaApp` | `openInViewer.mediaExtensions` |
| HTML | html htm | `openInViewer.htmlApp` | `openInViewer.htmlExtensions` |
| Blender | blend | `openInViewer.blendApp` | `openInViewer.blendExtensions` |
| Markdown | md markdown | `openInViewer.markdownEditor`（VS Code の中のエディター） | 空ならオフ（はじめはオフ） |

- 設定の画面（`Ctrl+,`）で「Open in Viewer」を探すと、拡張子がチェックボックスで並ぶ。外した拡張子は、VS Code のふつうの開き方になる。
- アプリは、実行ファイルの絶対パスで書く。例：`"openInViewer.imageApp": "C:\\Program Files\\Honeyview\\Honeyview.exe"`。
- アプリの設定はユーザーの設定にだけ書ける。開いたフォルダの設定が、勝手にアプリを起動できないようにするため。
- Git の差分は、VS Code の中で見える。
- 入れたあと初めて開いたときに、既定のエディターが複数あるという知らせが出たら、「別のアプリで開く」のまま残すほうを選ぶ。

### HTML のソースを見たいとき

HTML はブラウザで開くので、ソースは次のどれかで開く。

- エクスプローラーで右クリック →「ソースで開く」
- AI のチャットのリンクに、行の番号を付けてもらう（`page.html#L1-L2`）
- HTML を手で直すことが多いなら、`openInViewer.htmlExtensions` のチェックを外す

### Markdown

AI のチャットのリンクから .md を開くと、既定のエディターの設定が効かず、テキストエディターで開くことがある。`openInViewer.markdownEditor` に開きたいエディターを書くと、そのエディターで開き直す。例：`vscode.markdown.preview.editor`（VS Code のプレビュー）、`cweijan.markdownViewer`（Office Viewer）。

## 入れ方

[Releases](https://github.com/Amatsukast/open-in-viewer/releases) から `.vsix` をダウンロードして、VS Code の拡張機能の画面の「…」→「VSIX からのインストール」で選ぶ。または `code --install-extension open-in-viewer-0.1.0.vsix`。

`.vsix` を作るとき：`npx @vscode/vsce package --out dist/`

## 作り

VS Code と AI のチャットの、公開されていない動きに頼っている所がある（HTML と Markdown は、テキストエディターに新しく現れたタブを見て開き直す）。どちらかが大きく変わると、効かなくなるかもしれない。

## ライセンス

[MIT License](LICENSE)。**商用利用 OK**。会社の仕事でも、個人でも、無料で使える。改造も再配布もできる（再配布するときは、`LICENSE` の著作権表示とライセンスの文を一緒に入れる）。無保証。
