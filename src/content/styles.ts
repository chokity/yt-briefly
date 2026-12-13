export const WIDGET_CSS: string = `
:host { all: initial; display: block; margin: 12px 0; font-family: "Roboto", "Arial", sans-serif; }
.wrap { --bg: #f2f2f2; --fg: #0f0f0f; --muted: #606060; --accent: #c4302b; --btn: #e5e5e5; --btn-hover: #d9d9d9; --err: #b3261e; --link: #065fd4; --good: #1e7d32; --mid: #8a6d00; --bad: #b3261e; }
.wrap.dark { --bg: #272727; --fg: #f1f1f1; --muted: #aaaaaa; --accent: #ff4e45; --btn: #3f3f3f; --btn-hover: #4f4f4f; --err: #f2b8b5; --link: #3ea6ff; --good: #81c995; --mid: #fdd663; --bad: #f28b82; }
.bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
button { font: 500 14px/1 "Roboto", "Arial", sans-serif; color: var(--fg); background: var(--btn); border: 0; border-radius: 18px; padding: 10px 16px; cursor: pointer; }
button:hover:not(:disabled) { background: var(--btn-hover); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button:disabled { opacity: .6; cursor: progress; }
button.main::before { content: "✦ "; color: var(--accent); }
.status { font-size: 13px; color: var(--muted); }
.panel { margin-top: 10px; padding: 14px 16px; border-radius: 12px; background: var(--bg); color: var(--fg); font-size: 14px; line-height: 1.5; }
.panel[hidden] { display: none; }
.tldr { font-weight: 600; margin: 0 0 8px; }
ul { margin: 0 0 8px; padding-left: 20px; }
li { margin: 4px 0; }
button.ts { font: 500 12px/1.2 "Roboto", "Arial", sans-serif; font-variant-numeric: tabular-nums; color: var(--link); background: transparent; padding: 1px 4px; margin-right: 6px; border-radius: 4px; }
button.ts:hover { background: var(--btn); }
.verdict { margin: 0 0 10px; display: flex; flex-direction: column; gap: 2px; padding-left: 10px; border-left: 3px solid var(--muted); }
.verdict-label { font-weight: 600; font-size: 13px; }
.verdict-reason { font-size: 13px; color: var(--muted); }
.verdict.delivers { border-color: var(--good); } .verdict.delivers .verdict-label { color: var(--good); }
.verdict.partially { border-color: var(--mid); } .verdict.partially .verdict-label { color: var(--mid); }
.verdict.clickbait { border-color: var(--bad); } .verdict.clickbait .verdict-label { color: var(--bad); }
select.length { font: 500 13px/1 "Roboto", "Arial", sans-serif; color: var(--fg); background: var(--btn); border: 0; border-radius: 18px; padding: 9px 10px; cursor: pointer; }
select.length:disabled { opacity: .6; }
ol.chapters { margin: 0 0 8px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.chapter-head { display: flex; align-items: baseline; gap: 2px; }
.chapter-summary { margin: 2px 0 0; padding-left: 4px; }
.chat { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--btn); }
.chat-title { font-size: 13px; font-weight: 600; margin: 0 0 6px; }
.chat-log { display: flex; flex-direction: column; gap: 6px; max-height: 320px; overflow-y: auto; }
.chat-log:empty { display: none; }
.chat-q { margin: 0; font-weight: 500; align-self: flex-end; background: var(--btn); padding: 6px 10px; border-radius: 12px 12px 2px 12px; max-width: 85%; }
.chat-a { margin: 0; white-space: pre-wrap; max-width: 95%; }
.chat-a.pending { color: var(--muted); font-style: italic; }
.chat-note { color: var(--muted); font-size: 12px; }
.tokens-note { display: block; margin-top: 4px; }
.tokens { margin-left: auto; font-size: 12px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.chat-form { display: flex; gap: 8px; margin-top: 8px; }
.chat-form input { flex: 1; min-width: 0; font: 14px "Roboto", "Arial", sans-serif; color: var(--fg); background: transparent; border: 1px solid var(--muted); border-radius: 18px; padding: 8px 12px; }
.chat-form input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.chat-form button { padding: 8px 14px; font-size: 13px; }
.conclusion { margin: 0 0 8px; font-style: italic; }
.meta { font-size: 12px; color: var(--muted); margin: 0 0 10px; }
.error { color: var(--err); margin: 0 0 10px; }
.actions { display: flex; gap: 6px; flex-wrap: wrap; }
button.icon { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; padding: 0; border-radius: 50%; }
button.icon svg { display: block; }
button.icon.done { color: var(--good); }
button.icon.failed { color: var(--bad); }
`;
