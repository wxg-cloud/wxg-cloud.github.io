// 分类：skill / tool / software / website / resource / ai-benefits。
export const categories = [
  { id: 'all', name: '全部', icon: 'grid' },
  { id: 'skill', name: 'Skill', icon: 'sparkles' },
  { id: 'tool', name: '工具', icon: 'wrench' },
  { id: 'software', name: '软件', icon: 'window' },
  { id: 'website', name: '网站', icon: 'globe' },
  { id: 'resource', name: '资源', icon: 'layers' },
  { id: 'ai-benefits', name: 'AI福利', icon: 'gift' },
];

export const items = [
  {
    slug: 'word-to-pdf', name: 'Word 转 PDF', category: 'tool', icon: 'document', color: 'blue',
    description: '在浏览器中预览 Word 文档，通过另存为 PDF 导出，文件无需上传。',
    tags: ['文档转换', '本地处理'], keywords: 'word docx pdf 转换 导出 打印 办公',
    environment: '建议使用桌面版 Chrome 或 Edge；支持 .docx，单个文件最大 20 MB。',
    features: ['选择或拖入 Word 文档，在本地解析文字、表格与图片。', '预览文档后，通过浏览器打印窗口另存为 PDF。', '解析库随网站提供，文档内容不上传到服务器。'],
    steps: ['点击「打开转换工具」，选择或拖入一个 .docx 文件。', '等待预览完成，核对内容与排版。', '点击「导出 PDF」，在打印窗口选择「另存为 PDF」或「Microsoft Print to PDF」。', '关闭打印页眉页脚，核对纸张尺寸与页数后保存。'],
    notes: '旧版 .doc 文件请先用 Word 或 WPS 另存为 .docx。浏览器排版可能与 Word 有差异，复杂公式、浮动对象、批注和修订等内容请用原软件导出 PDF。',
    url: 'demos/word-to-pdf/', local: true, action: '打开转换工具',
  },
  {
    slug: 'earth-moon', name: '地月系三维模型', category: 'website', icon: 'orbit', color: 'blue',
    description: '在三维空间中观察地球、月球与月相变化，拖拽即可切换观察角度。',
    tags: ['三维交互', '天文科普'], keywords: 'earth moon 地球 月球 天文 模型',
    environment: '支持 WebGL 的现代浏览器；需联网加载原页面依赖',
    url: 'demos/earth-moon/', action: '打开模型', local: true,
    features: ['拖拽旋转视角，使用滚轮或双指缩放。', '播放月相变化，调整时间轴与演化速度。', '切换全景、地球、月球等观察视角。', '切换教学比例与真实距离比例。'],
    steps: ['打开模型，等待三维场景加载。', '拖拽场景或使用右侧按钮切换视角。', '使用底部时间轴观察不同阶段的月相。'],
    notes: '模型适合交互演示与教学观察，其中部分运动与数值采用简化表达。',
  },
  {
    slug: 'aliyun-bailian-student-coupon', name: '阿里云百炼学生认证领 300 元抵扣券', category: 'ai-benefits', icon: 'gift', color: 'gold',
    description: '完成学生认证可领取 300 元抵扣券，用于抵扣阿里云百炼相关费用；活动截至 2027 年 3 月 31 日。',
    tags: ['学生优惠', '大模型', '抵扣券'], keywords: '阿里云 百炼 学生认证 300元 抵扣券 AI福利 高校',
    url: 'https://www.aliyun.com/activity/hub/student?spm=5176.47234036.J_1111_floating.4.59441d9cahrMwl', action: '立即领取',
    features: ['领取 300 元抵扣券，可用于抵扣百炼大模型推理、训练和部署费用。'],
    conditions: ['面向中国高校学生，活动说明包含港澳台地区高校学生。', '需完成阿里云账号实名认证和学生认证，领取资格以阿里云页面审核结果为准。', '每人每 12 个月限领 1 张，已领取过的账号不可重复领取。'],
    validity: '抵扣券自领取之日起 1 年有效；具体适用范围以订单页面为准。',
    deadline: '活动截止时间为 2027 年 3 月 31 日。',
  },
];
