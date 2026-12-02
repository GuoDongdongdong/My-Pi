# 快捷键参考

Pi 提供 `app.session.new` 等有名称的操作，可以为它们绑定快捷键。在 Pi 的[用户配置](configuration.md#agent-directory)中，可以更改默认绑定，也可以为尚未绑定的操作指定快捷键。

使用 `/hotkeys` 查看主编辑器和应用当前生效的快捷键。

<a id="assign-keybindings"></a>

## 设置快捷键

创建 `<agent-dir>/keybindings.json`。智能体目录默认为 `~/.pi/agent`，参见[智能体目录](configuration.md#agent-directory)。

给每个操作标识符指定一个按键或按键列表：

```json
{
  "$schema": "https://pi.dev/schemas/keybindings.schema.json",
  "app.session.new": "ctrl+shift+n",
  "app.session.tree": ["ctrl+shift+t", "alt+shift+t"]
}
```

自定义值会替换该操作的默认绑定。用空列表禁用某个操作的快捷键：

```json
{
  "tui.altScreen.pageUp": []
}
```

编辑文件后运行 `/reload`，将更改应用到当前会话。

## 按键语法

用 `modifier+key` 表示组合键。修饰键包括 `ctrl`、`shift`、`alt` 和 `super`，可以组合使用。可用按键如下：

- **字母：** `a-z`
- **数字：** `0-9`
- **特殊键：** `escape`、`esc`、`enter`、`return`、`tab`、`space`、`backspace`、`delete`、`insert`、`clear`、`home`、`end`、`pageUp`、`pageDown`、`up`、`down`、`left`、`right`
- **功能键：** `f1`-`f12`
- **符号：** `` ` ``、`-`、`=`、`[`、`]`、`\`、`;`、`'`、`,`、`.`、`/`、`!`、`@`、`#`、`$`、`%`、`^`、`&`、`*`、`(`、`)`、`_`、`+`、`|`、`~`、`{`、`}`、`:`、`<`、`>`、`?`

例如：`ctrl+shift+x`、`alt+ctrl+x`、`ctrl+shift+alt+x`、`super+k`、`ctrl+super+k` 和 `ctrl+1`。

使用 `super` 的绑定要求终端能单独报告该修饰键，通常通过 Kitty 键盘协议实现。不支持的终端上，这类绑定可能无法使用。

## 操作

### 终端界面

#### 光标移动

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `tui.editor.cursorUp` | `up` | 向上移动光标，到达顶部时浏览更早的历史 |
| `tui.editor.cursorDown` | `down` | 向下移动光标，到达底部时浏览更新的历史 |
| `tui.editor.historyPrevious` | 无 | 选择上一条提示词历史记录 |
| `tui.editor.historyNext` | 无 | 选择下一条提示词历史记录 |
| `tui.editor.cursorLeft` | `left`、`ctrl+b` | 光标左移 |
| `tui.editor.cursorRight` | `right`、`ctrl+f` | 光标右移 |
| `tui.editor.cursorWordLeft` | `alt+left`、`ctrl+left`、`alt+b` | 光标向左移动一个词 |
| `tui.editor.cursorWordRight` | `alt+right`、`ctrl+right`、`alt+f` | 光标向右移动一个词 |
| `tui.editor.cursorLineStart` | `home`、`ctrl+a` | 移到行首 |
| `tui.editor.cursorLineEnd` | `end`、`ctrl+e` | 移到行尾 |
| `tui.editor.jumpForward` | `ctrl+]` | 向前跳到指定字符 |
| `tui.editor.jumpBackward` | `ctrl+alt+]` | 向后跳到指定字符 |
| `tui.editor.pageUp` | `pageUp`、`ctrl+pageUp` | 向上翻页 |
| `tui.editor.pageDown` | `pageDown`、`ctrl+pageDown` | 向下翻页 |

专用历史操作不受光标位置限制，会直接浏览提示词历史，并优先于同键绑定的应用操作。

#### 文本编辑

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `tui.editor.deleteCharBackward` | `backspace` | 删除前一个字符 |
| `tui.editor.deleteCharForward` | `delete`、`ctrl+d` | 删除后一个字符 |
| `tui.editor.deleteWordBackward` | `ctrl+w`、`alt+backspace` | 向前删除一个词 |
| `tui.editor.deleteWordForward` | `alt+d`、`alt+delete` | 向后删除一个词 |
| `tui.editor.deleteToLineStart` | `ctrl+u` | 删除到行首 |
| `tui.editor.deleteToLineEnd` | `ctrl+k` | 删除到行尾 |
| `tui.editor.yank` | `ctrl+y` | 粘贴最近删除的文本 |
| `tui.editor.yankPop` | `alt+y` | 粘贴后循环切换至其他已删除文本 |
| `tui.editor.undo` | `ctrl+-`（Windows 为 `ctrl+z`，WSL 为 `alt+z`） | 撤销上一次编辑 |

#### 输入与选择

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `tui.input.newLine` | `shift+enter`、`ctrl+j` | 插入换行 |
| `tui.input.submit` | `enter` | 提交输入 |
| `tui.input.tab` | `tab` | Tab 或自动补全 |
| `tui.input.copy` | `ctrl+c` | 复制选区 |
| `tui.select.up` | `up` | 将选择上移 |
| `tui.select.down` | `down` | 将选择下移 |
| `tui.select.pageUp` | `pageUp` | 在列表中向上翻页 |
| `tui.select.pageDown` | `pageDown` | 在列表中向下翻页 |
| `tui.select.confirm` | `enter` | 确认选择 |
| `tui.select.cancel` | `escape`、`ctrl+c` | 取消选择 |

#### 全屏

在全屏模式下，这些操作控制对话记录，并优先于绑定同一按键的编辑器操作。当浮层或自动补全、`/settings`、模型选择器等可滚动列表获得焦点时，滚动和提示词跳转操作会交给当前控件，而不是对话记录，因此 `tui.select.pageUp` 和 `tui.select.pageDown` 会移动列表选择。对话记录搜索仍然可用。

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `tui.altScreen.pageUp` | `pageUp` | 将对话记录向上滚动一页 |
| `tui.altScreen.pageDown` | `pageDown` | 将对话记录向下滚动一页 |
| `tui.altScreen.halfPageUp` | 无 | 将对话记录向上滚动半页 |
| `tui.altScreen.halfPageDown` | 无 | 将对话记录向下滚动半页 |
| `tui.altScreen.lineUp` | 无 | 将对话记录向上滚动一行 |
| `tui.altScreen.lineDown` | 无 | 将对话记录向下滚动一行 |
| `tui.altScreen.previousPrompt` | `ctrl+shift+up`、`ctrl+up`（Windows 和 WSL 仅用 `ctrl+up`） | 跳到上一条有标记的消息 |
| `tui.altScreen.nextPrompt` | `ctrl+shift+down`、`ctrl+down`（Windows 和 WSL 仅用 `ctrl+down`） | 跳到下一条有标记的消息 |
| `tui.altScreen.search` | `ctrl+shift+f`（Windows 和 WSL 为 `ctrl+f`） | 搜索已渲染的对话记录 |
| `tui.altScreen.searchNext` | `enter`、`ctrl+g` | 搜索时选择下一个匹配项 |
| `tui.altScreen.searchPrevious` | `shift+enter`、`ctrl+shift+g` | 搜索时选择上一个匹配项 |
| `tui.altScreen.searchClose` | `escape` | 关闭对话记录搜索 |
| `tui.altScreen.top` | `ctrl+home` | 滚动到对话记录开头 |
| `tui.altScreen.bottom` | `ctrl+end` | 滚动到对话记录末尾并跟随新输出 |

### 应用

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `app.interrupt` | `escape` | 取消或中止 |
| `app.clear` | `ctrl+c` | 第一次清空编辑器，第二次退出 |
| `app.exit` | `ctrl+d` | 退出（编辑器为空时） |
| `app.suspend` | `ctrl+z`（Windows 无默认绑定） | 挂起到后台 |
| `app.editor.external` | `ctrl+g` | 在外部编辑器中打开（依次尝试 `externalEditor`、`$VISUAL`、`$EDITOR`，最后在 Windows 上用记事本，其他平台用 `nano`） |
| `app.clipboard.pasteImage` | `ctrl+v`（Windows 和 WSL 为 `alt+v`、`ctrl+v`） | 粘贴剪贴板中的文件（仅 macOS）、图像或文本 |

Windows 终端不支持 Unix 作业控制，因此原生 Windows 上的 `app.suspend` 没有默认绑定。如果手动绑定，Pi 会显示状态消息，而不是挂起。WSL 中仍可正常使用 `ctrl+z` 和 `fg`。

### 会话

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `app.session.new` | 无 | 开始新会话（`/new`） |
| `app.session.tree` | 无 | 打开会话树浏览器（`/tree`） |
| `app.session.fork` | 无 | 从当前会话创建分支（`/fork`） |
| `app.session.resume` | 无 | 打开会话恢复选择器（`/resume`） |
| `app.session.togglePath` | `ctrl+p` | 切换路径显示 |
| `app.session.toggleSort` | `ctrl+s` | 切换排序方式 |
| `app.session.toggleNamedFilter` | `ctrl+n` | 切换仅显示已命名会话的筛选条件 |
| `app.session.rename` | `ctrl+r` | 重命名会话 |
| `app.session.delete` | `ctrl+d` | 删除会话 |
| `app.session.deleteNoninvasive` | `ctrl+backspace` | 查询为空时删除会话 |

### 模型与思考

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `app.model.select` | `ctrl+l` | 打开模型选择器 |
| `app.model.cycleForward` | `ctrl+p` | 循环切换到下一个模型 |
| `app.model.cycleBackward` | `shift+ctrl+p`（Windows 和 WSL 为 `alt+p`） | 循环切换到上一个模型 |
| `app.models.save` | `ctrl+s` | 将选定的默认模型或限定模型配置保存到设置 |
| `app.thinking.cycle` | `shift+tab` | 循环切换思考级别 |
| `app.thinking.save` | `ctrl+s` | 将当前思考级别保存到设置 |
| `app.thinking.toggle` | `ctrl+t` | 折叠或展开思考内容 |

### 显示与消息队列

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `app.tools.expand` | `ctrl+o` | 折叠或展开工具输出 |
| `app.message.copy` | `ctrl+x` | 在 `/tree` 中复制选中的消息；全屏模式下，如果 `fullscreenCopyOnSelect` 为 `false`，则复制当前选区；其他情况下复制最后一条助手消息。在 OAuth 登录界面上复制登录链接 |
| `app.message.followUp` | `alt+enter`（Windows 和 WSL 为 `ctrl+q`） | 将后续消息加入队列 |
| `app.message.dequeue` | `alt+up`（Windows 和 WSL 为 `alt+q`） | 将排队消息放回编辑器 |

### 会话树导航

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `app.tree.foldOrUp` | `ctrl+left`、`alt+left` | 折叠当前分支片段，或跳到上一片段开头 |
| `app.tree.unfoldOrDown` | `ctrl+right`、`alt+right` | 展开当前分支片段，或跳到下一片段开头或分支末尾 |
| `app.tree.editLabel` | `shift+l` | 编辑选中树节点的标签 |
| `app.tree.toggleLabelTimestamp` | `shift+t` | 切换树中的标签时间戳显示 |
| `app.tree.filter.default` | `ctrl+d` | 将会话树筛选切换至默认视图 |
| `app.tree.filter.noTools` | `ctrl+t` | 切换隐藏工具结果的筛选条件 |
| `app.tree.filter.userOnly` | `ctrl+u` | 切换仅显示用户消息的筛选条件 |
| `app.tree.filter.labeledOnly` | `ctrl+l` | 切换仅显示带标签条目的筛选条件 |
| `app.tree.filter.all` | `ctrl+a` | 切换显示所有条目的筛选条件 |
| `app.tree.filter.cycleForward` | `ctrl+o` | 向前循环切换筛选条件 |
| `app.tree.filter.cycleBackward` | `shift+ctrl+o` | 向后循环切换筛选条件 |

### 限定模型选择器

以下快捷键用于由 `/scoped-models` 打开的限定模型选择器。

| 快捷键 ID | 默认绑定 | 说明 |
|---|---|---|
| `app.models.enableAll` | `ctrl+a` | 启用所有模型；有搜索条件时启用所有匹配项 |
| `app.models.clearAll` | `ctrl+x` | 清除所有模型；有搜索条件时清除所有匹配项 |
| `app.models.toggleProvider` | `ctrl+p` | 批量启用或禁用当前提供商的模型 |
| `app.models.reorderUp` | `alt+up` | 将选中的模型在循环顺序中上移 |
| `app.models.reorderDown` | `alt+down` | 将选中的模型在循环顺序中下移 |
