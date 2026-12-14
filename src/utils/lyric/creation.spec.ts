import { expect, it } from "vitest";
import { lyricCreation, lyricFeatureTags } from "./creation";
import { parseLyric } from "./parse";

it("区分 TTML 翻译、发音和显式关闭的自动创建标记", () => {
  const content = `<i:translation automaticallyCreated='false'/>
    <i:transliteration xml:lang="ja-Latn" automaticallyCreated="true"/>
    <!-- <translation automaticallyCreated="true"/> -->`;
  expect(lyricCreation({ content })).toEqual({ translation: false, pronunciation: true });
});

it("识别 QM 翻译声明和 LRCN 2.4 附属区段", () => {
  expect(
    lyricFeatureTags(
      {
        content: "[transliteration: format@LRCN Trans]\n[autoCreated]",
        translation: "[00:00]以下歌词翻译由文曲大模型提供",
      },
      [],
    ),
  ).toEqual(["autoTranslationTag", "autoPronunciationTag"]);
});

it("按 LRCN 3.0 区段识别逐字发音，原文标记不影响附属轨", () => {
  const content = `[Lyrics Next]
[version:3.0]
[lyrics: format@LRCN]
[00:00,00:02,L1]<00:00,00:01>你<00:01,00:02>好
[translate: format@LRCN Trans]
[lang:en]
[autoCreated]
[00:00,L1]Hello
[transliteration: format@LRCN Trans]
[lang:zh-Latn]
[00:00,L1]<00:00,00:01>ni <00:01,00:02>hao`;
  const lines = parseLyric({ content }, "lrcn");
  expect(lyricFeatureTags({ content }, lines)).toEqual([
    "autoTranslationTag",
    "wordPronunciationTag",
  ]);
  const auto = content.replace("[lang:zh-Latn]", "[lang:zh-Latn]\n[autoCreated]");
  expect(lyricFeatureTags({ content: auto }, lines)).toEqual([
    "autoTranslationTag",
    "autoWordPronunciationTag",
  ]);
});
