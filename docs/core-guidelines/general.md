# G: 通用

适用于本仓库全部代码,以及这套规范自身的规则。

<a id="g1"></a>
## G.1: 每条规则用标准格式写

### 理由

固定格式让每条规则的要求、依据与边界落在同一位置;稳定 ID 让评审可以直接引用而不必复述规则内容。

### 反例

```md
## 回调

回调以前出过问题,尽量别用。
```

没有 ID,标题不是祈使句,要求埋在理由里,也没有说明怎么判定违规。

### 正例

```md
<a id="g9"></a>
## G.9: <一句祈使句>

### 理由
### 反例
### 正例
### 执行
```

### 说明

每个分节一个文件,按分节命名(如 `general.md`)。一级标题为 `<字母>: <名称>`,后接一段说明范围;字母可以多个,在分节间唯一。[README.md](README.md) 列出全部分节与规则,新增规则时同一变更里更新它。

规则是分节文件里的二级标题 `<字母>.<n>: <标题>`;标题前放 `<a id>` 锚点,值为小写 ID 去掉点(如 `g1`)。`<n>` 从 1 起按新增顺序计数,删除过的编号不再复用。标题是一句祈使句,陈述要求。

正文是固定顺序的三级标题:`### 理由` 与 `### 执行` 必填;`### 反例` 与 `### 正例` 至少给一个;其余标题没有内容就省略。

- `### 理由`:规则防住的缺陷或成本。
- `### 反例`:一个违规写法。
- `### 正例`:同一场景的合规写法。
- `### 备选`:被禁止构造的替代方案。
- `### 例外`:规则不覆盖的情形。
- `### 说明`:定义与细节。
- `### 执行`:拒绝违规的检查,或评审要标记什么。

句子短、直接。

### 执行

评审:格式偏离就标记。

<a id="g2"></a>
## G.2: 公共接口参数不用回调

### 理由

- 难读、难推理:回调参数的类型不说明被调方何时调用它、调用几次、抛异常时怎样。
- 不可序列化:函数无法跨进程边界,接口因此不能是 HTTP/远程 API 方法或 SDK 方法。

### 反例

```ts
export interface UploadProgress { readonly loaded: number; readonly total?: number }

/** 上传 data;onProgress 对每个分片运行一次。 */
export declare function upload(
  data: Uint8Array,
  onProgress?: (progress: UploadProgress) => void,
): Promise<string>
```

`onProgress` 会不会在 promise 落定后运行?它抛异常会怎样?签名都没说。

### 正例

```ts
export type UploadEvent =
  | { readonly type: 'progress'; readonly loaded: number; readonly total?: number }
  | { readonly type: 'done'; readonly fileId: string }

/**
 * 上传 data。每个分片产出一个 progress,最后产出 done。
 * 失败时下一次读取抛错;提前结束循环即取消上传。
 */
export declare function upload(data: Uint8Array): AsyncIterable<UploadEvent>
```

顺序、失败与取消都遵循迭代协议;调用方的异常留在调用方的循环里。

### 备选

- 只有一个结果:返回 `Promise`。
- 需要中间结果(例如后续步骤要用的新建子项 id):拆成调用方自己排序的多次调用。
- 一串值:返回 `AsyncIterable`。
- 通知任意多个监听者:用类型化事件,消费方通过监听面订阅。
- 可替换的策略或工厂:声明成服务,由提供方实现。

### 例外

- 事件处理器:调用方注册来接收事件的函数或对象,例如组件的事件 prop(`onClick`),或订阅函数(注册返回 disposer)。
- 被调方在调用返回或其 promise 落定前就调用完毕、异常回到调用方、且不会被保存的函数,例如比较器或锁内任务。

### 说明

公共接口指包入口导出、服务方法、HTTP/远程 API 方法与 SDK 方法。

### 执行

评审:新增或修改的公共接口里出现函数类型参数(或 options 参数的函数字段),且没有例外覆盖,就标记。

<a id="g3"></a>
## G.3: 能脚本检查的规则必须同 PR 带门禁

### 理由

评审者会忘规则,同一违例反复回来。门禁自动拒绝新增违例,并把存量记录成清单,让规则现在生效、存量以后再修。

### 反例

```md
### 执行

评审:标记空的 catch 子句。
```

脚本能找出所有空 catch 子句,这条规则却靠每个评审者记得。

### 正例

```md
### 执行

`verify-empty-catch` 拒绝新增的空 `catch` 子句。
```

### 说明

能脚本检查指不需要人工判断就能发现违例,例如语法形式、导入或文本模式。需要判断的规则保持评审制,例如回调是否落在 [G.2](#g2) 的例外里。

同一变更里:

- 加门禁:对清单未记录的任何违例都失败。
- 写出存量违例清单;没有存量时清单可以为空,由门禁在第一次出现违例时要求补录。没有命令生成清单。
- 在 `scripts/run-gates.ts` 注册门禁,让它进入 `check:all` 与 CI。
- 在规则的 `### 执行` 里点名门禁。

清单条目不再匹配任何代码时门禁也失败;评审拒绝往清单里加条目,清单只缩小。

### 执行

评审:新增了能脚本检查的规则却没有门禁,或往门禁清单里加了条目,就标记。

<a id="g4"></a>
## G.4: 只存状态,派生值用函数或方法计算

### 理由

- 过期值:存储的派生值只在每个对源的写入都同步更新它时才正确。新的写入路径、提前返回或两次写之间的异常都会让它错误,而且没有任何东西报告差异。
- 不变量分散:存储值与源的关系必须在对源的每次操作后成立,所以每个写者都要维护它。一个函数把关系写在一处。
- 两个答案:存储值与源不一致时,读者无法判断哪个正确。

### 反例

```ts
/** 一个回合内的工具调用。 */
export class ToolCalls {
  private readonly finished = new Map<string, boolean>()
  private pendingCount = 0

  start(id: string): void {
    this.finished.set(id, false)
    this.pendingCount++
  }

  finish(id: string): void {
    this.finished.set(id, true)
    this.pendingCount--
  }

  /** 已开始但未结束的调用数。 */
  pending(): number {
    return this.pendingCount
  }
}
```

`pendingCount` 表示 `finished` 中未完成的调用数。对同一个 id 第二次 `start` 或 `finish`、或对未知 id `finish`,都会改变它,而那个数并没有变;之后每个对 `finished` 的操作也都必须更新它。

### 正例

```ts
/** 一个回合内的工具调用。 */
export class ToolCalls {
  private readonly finished = new Map<string, boolean>()

  start(id: string): void {
    this.finished.set(id, false)
  }

  finish(id: string): void {
    this.finished.set(id, true)
  }

  /** 已开始但未结束的调用数。 */
  pending(): number {
    return [...this.finished.values()].filter(done => !done).length
  }
}
```

`finished` 是唯一存储的值;`pending()` 在任何调用序列后都正确。

### 备选

- 一个对象字段派生的值:该对象的方法或 getter。
- 多个对象或纯数据派生的值:接收它们作为参数的自由函数。
- React 组件渲染的值:在渲染时计算,不放进 state 或 effect;`useMemo` 且依赖完整时属于例外中的缓存。
- 每次读取都计算太慢:满足例外条件的缓存。

### 例外

- 从之后不再变化的源计算一次:模块常量由另一个常量构造,或构造函数里从 `readonly` 值计算的 `readonly` 字段。
- 在一次渲染内计算并被该渲染输出读取:`const` 被返回的元素及其携带的处理器使用;下次渲染会重新计算。
- 缓存:只为性能保留的派生值。缓存必须有唯一写者,输入变化时由写者重算、清除或应用一个更新函数,或记录计算时基于的输入版本并在不一致时重算;读缓存必须得到与新计算相同的结果(或带输入版本标签,且读者能处理);缓存可以只以时间为代价丢弃。

### 说明

存储值是后续调用、渲染或事件处理器读取的变量或属性:类字段、对象属性、模块或闭包变量、React state 或 ref、store 条目、持久化记录。只有写入它的那次调用读取的局部变量不是存储值。

存储值是派生的,指代码意图让它每次读取时都等于同一程序中其他状态(内存或持久化记录)的纯函数结果。意图体现在名字、文档和读者上。读取返回不同的值就是过期,这正是本规则要防的缺陷。

不是派生的存储值就是状态,例如用户或其他程序的输入(网络响应)、未保留事件累积的结果、当前时间、生成的 id、为让后续改动不影响其源而保留的副本(初始值、编辑前的内容)。

### 执行

评审:新增或修改的存储值若为派生且没有例外覆盖,就标记;缓存没有唯一写者、无法得知反映的输入、或过期结果到达不处理它的读者,也标记。是否为派生需要判断,[G.3](#g3) 因此不为这条规则配门禁。

<a id="g5"></a>
## G.5: 禁止嵌套三元表达式,操作数保持字面量级

### 理由

三元表达式一眼可读,是因为一个测试配两个值。在它的测试或分支里再嵌一个三元,就把第二个决策藏进一个值里:读者必须先安顿第一个测试,才知道哪个值属于哪个测试;而 `a ? x : b ? y : z` 这样的链读起来像 case 列表,最后一个 case 悄悄覆盖其余全部值。操作数里做计算、调用或构造值,同样藏起一步。

### 反例

```ts
export type Status = 'ok' | 'warn' | 'error'

export function statusLabel(status: Status): string {
  return status === 'ok' ? 'ok' : status === 'warn' ? 'warn' : 'error'
}
```

第二个测试是第一个表达式的 false 分支,读者必须先处理完第一个测试才会遇到它。

### 正例

```ts
export type Status = 'ok' | 'warn' | 'error'

export function statusLabel(status: Status): string {
  if (status === 'ok') return 'ok'
  if (status === 'warn') return 'warn'
  return 'error'
}
```

每个测试独立,最后一行明显是剩余情况。

### 备选

- 一系列测试:返回或赋值的 `if`,或对判别字段 `switch`。
- 每个 case 一个值:按判别字段定型的查找表,如 `Record<Status, string>`。
- 分支里要计算、调用或构造值:在该分支内用 `if` 计算,只运行被选中的分支。

### 例外

操作数里在"被调用或构造时"才运行的代码:函数体、类属性初始化、静态块。那里的条件表达式不算另一层嵌套。

### 说明

允许的形态是 `condition ? A : B`,例如 `enabled ? 'on' : 'off'`。

- `A` 与 `B` 是字面量级:字面量、引用(`undefined`、`this`、`count`),或对它们的属性或元素访问(`entry.label`)。
- `condition` 是上述表达式之一,或其中两个的一个运算符组合(`a === b`、`x || y`),可以带一个 `!`。

超出这些形态的操作数是阅读判断,由评审决定是否仍算字面量级([G.3](#g3))。

### 执行

`verify-no-nested-ternary` 拒绝嵌套的条件表达式;评审标记超出说明中形态的操作数。

<a id="g6"></a>
## G.6: 不在基础设施里实现具体业务

### 理由

基础设施被所有业务共享,所以为某一个业务加的分支、调用或参数会进入每个消费者的行为与契约;业务下线后,还会留下没人敢删的代码。反向依赖也让基础设施依赖业务,于是它无法独立启动、测试或替换,依赖图还可能成环。

### 反例

```ts
export declare function prepareForBusinessA(source: string): void
export declare function renderNode(node: unknown, options: { businessACompact?: boolean }): void

export function handle(source: string, node: unknown): void {
  if (source === 'business-a') prepareForBusinessA(source)
  renderNode(node, { businessACompact: true })
}
```

按业务来源分支、直接调用业务函数、为单一业务携带开关——每一行都让基础设施认识一个具体业务。

### 正例

```ts
export interface Publisher { onSessionArchived(id: string): Promise<void> }

const publishers = new Set<Publisher>()

/** 注册发布方;返回的 disposer 在卸载时移除它。 */
export function registerPublisher(publisher: Publisher): () => void {
  publishers.add(publisher)
  return () => publishers.delete(publisher)
}

/** 把归档事件广播给每个已注册的发布方。 */
export async function publishArchived(id: string): Promise<void> {
  await Promise.all([...publishers].map(publisher => publisher.onSessionArchived(id)))
}
```

基础设施只持有接口与列表,业务在加载时注册自己,随 disposer 离开。

### 备选

- 反向调用:注册面(`register` 返回 disposer),基础设施只持接口与列表。
- 广播结果或链式决策:类型化事件,订阅后链式处理。
- `if/else` 与专用控制参数:没有替代写法——删掉它们,让能力回到业务模块,通过注册面或事件重新接入。

### 例外

- 对所有业务一视同仁的通用机制(排序、虚拟化、可访问性)不是特定业务需求。
- 由配置驱动的开关不是按业务名分支;以某个业务命名的开关仍是专用参数。

### 说明

基础设施指被多个业务共享、其行为被每个消费者继承的模块,包括核心服务与共享包。特定业务需求表现为:按业务来源或名称分支;直接调用某个业务的模块或成员;为单一业务新增控制参数或开关。代码里出现业务、产品或实验代号就是信号。

### 执行

评审:基础设施里按业务来源或名称分支、新增直接调用业务模块或成员的依赖、为单一业务加的参数或开关,都标记;注册面与事件的实现不算。

<a id="g7"></a>
## G.7: 在集成点把外部数据翻译成领域类型

### 理由

外部系统可以改变字段、状态值或默认值,而不改变本系统做什么。在系统交互处把这些差异转换掉,领域代码才能对每个来源应用同一套规则。

### 反例

```ts
export type Server = { url: string; disabled?: 'Y' | 'N' }

export function isEnabled(server: Server): boolean {
  return server.disabled !== 'Y'
}
```

共享的 `Server` 类型把供应商的标记暴露给所有调用方,哪怕它们只用 `isEnabled`。

### 正例

```ts
type VendorServer = { url: string; disabled?: 'Y' | 'N' }
export type Server = { url: string; enabled: boolean }

export function fromVendor(server: VendorServer): Server {
  return { url: server.url, enabled: server.disabled !== 'Y' }
}
```

适配器接收已校验的供应商值,导入方只看到领域字段 `enabled`。

### 说明

写回外部格式时,在同一个集成点转换回去。单个来源用一个转换函数就够;需要时再加接口或注册面。

### 执行

评审:领域类型暴露来源特有字段、领域代码解释来源特有编码或默认值,就标记。把来源标识当数据传递(例如用于诊断)不违反本规则。

<a id="g8"></a>
## G.8: 让非法状态不可表示

### 理由

类型允许非法组合时,每个消费者都必须知道要拒绝哪些组合。把不变量编码进类型,消费者才能依赖它。

### 反例

```ts
export type Upload = { phase: 'idle' | 'running'; abort?: AbortController }
```

上传可以在 `running` 而没有 `abort` 控制器。

### 正例

```ts
export type Upload =
  | { readonly phase: 'idle' }
  | { readonly phase: 'running'; readonly abort: AbortController }
```

`running` 变体要求控制器;状态转换替换整个变体,而不是原地改标签。

### 说明

输入需要运行时校验时,解析成能表达已校验约束的类型,或拒绝它。生命周期转换先检查当前阶段(除非输入类型已保证),再构造合法的下一个变体。相互独立的事实放进不同字段。

### 执行

评审:允许非法组合的类型、返回类型宽到无法表达校验结果的解析器、接受非法源阶段的转换,都标记。
