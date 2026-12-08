<script setup>
import { RouterLink } from 'vue-router';
</script>

<template>
  <main class="guide-page" style="width:100%;margin:auto">
    <RouterLink to="/overview">← 返回工作台</RouterLink>
    <h1>Codex 问答示例</h1>
    <p>在本地 Codex 打开错题本项目，发送照片、PDF 或文字，说明要整理的范围。写入后，工作台会自动检测题库文件的变化。</p>

    <h2>录入试卷错题</h2>
    <pre style="white-space:pre-wrap;overflow-wrap:anywhere">把附件的第 5、6、9 题加入数学错题本，分类用「数列」。保留原题，填写答案和解析。有卷名和题号时自动填写来源，例如「高三数学周练 12 第9题」。信息不全就留空。解析写清关键一步，备注只写易错点。</pre>
    <pre style="white-space:pre-wrap;overflow-wrap:anywhere">把化学试卷第 2 题 C、第 3 题 A 和 C 分别录成判断题。答案只写「正确」或「错误」，每条都写解析，备注留空。化学式和方程式用公式排版。需要题图时裁掉无关区域、转正并做黑白清晰化。</pre>

    <h2>把笔记整理成可打印条目</h2>
    <pre style="white-space:pre-wrap;overflow-wrap:anywhere">把这份 PDF 整理成一条化学笔记。题目栏写笔记标题，解析栏按原笔记的分点顺序整理，重要公式用公式排版。需要保留的图截取后插在对应段落，答案和备注留空。</pre>
    <p>在学科页顶部选「笔记」，勾选条目后打开打印预览，并勾选「解析」。打印编号按勾选顺序排列。</p>

    <h2>公式、格式和图片</h2>
    <ul>
      <li>行内公式用 <code>\( ... \)</code>，独立公式用 <code>\[ ... \]</code>，化学式例如 <code>\(\ce{SO4^2-}\)</code>。写入 JSON 时，公式的反斜杠需要双写。</li>
      <li>题目和解析工具栏支持插入分式、上下标和化学式。选中文字可加粗、加下划线，或设为黑、红、蓝。</li>
      <li>在「本题图片」中上传或处理图片，再从题目或解析工具栏选图插入。点击编辑器里的图片标记可调整比例，点击打印预览里的图片可查看大图。</li>
    </ul>

    <h2>筛选、复习与导出</h2>
    <ul>
      <li>学科页可按专题、关键词、来源和上传时间筛选。用「按日期选择」可跨月勾选多天，确认后把相关错题和笔记追加到本次打印。</li>
      <li>「错题复习」可按学科和类别选题，按顺序或随机复习。判断题和单选题会即时判分，文本题可自评。开始后的进度可从历史复习记录继续。</li>
      <li>点击纸面放大预览，用左右两侧翻页。检查纸张、打印顺序和解析显隐后，点击「导出 PDF」，在浏览器打印对话框保存。</li>
    </ul>

    <h2>补充英语单词表</h2>
    <pre style="white-space:pre-wrap;overflow-wrap:anywhere">从尚未整理词汇的英语题里挑出较难单词，和我提供的词表去重，再逐行追加。更新词表后，把本批检查过的题设为 vocabularyProcessed: true，下次整理时跳过。</pre>

    <h2>本地录入命令</h2>
    <pre>node scripts/add-question.mjs examples/new-question.json
node scripts/validate.mjs</pre>
    <p>题库按学科保存在 题库目录的 <code>subjects/</code>，题图保存在 题库目录的 <code>assets/</code>。更新同一条记录时，在录入命令末尾加 <code>--replace</code>。完整字段和图片引用格式见项目内的 <code>QUESTION_FORMAT.md</code>。</p>
  </main>
</template>
