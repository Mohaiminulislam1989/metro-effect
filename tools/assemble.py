#!/usr/bin/env python3
"""Assemble src/ into engine/metro.html (single file). Run after editing anything in src/."""
import json, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
shell = (R/'src/shell.html').read_text(encoding='utf-8')
demo = json.loads((R/'examples/idea-to-launch.json').read_text(encoding='utf-8'))
out = (shell.replace('/*{{STYLE}}*/', (R/'src/style.css').read_text(encoding='utf-8').strip())
            .replace('/*{{MAIN}}*/', (R/'src/main.js').read_text(encoding='utf-8').strip())
            .replace('/*{{MODULE}}*/', (R/'src/metro3d.js').read_text(encoding='utf-8').strip())
            .replace('/*{{JOURNEY}}*/', json.dumps(demo, ensure_ascii=False, indent=1).replace('</', '<\\/')))
(R/'engine').mkdir(exist_ok=True)
(R/'engine/metro.html').write_text(out, encoding='utf-8')
print('engine/metro.html', len(out), 'bytes')
