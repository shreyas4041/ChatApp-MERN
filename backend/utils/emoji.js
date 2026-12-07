// A reaction is one short emoji, or a custom emoji written as :name:
const CUSTOM_EMOJI = /^:[a-z0-9_+-]{2,32}:$/;
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️)+$/u;
const HAS_PICTURE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u;

const isValidReaction = (value) =>
  typeof value === "string" &&
  (CUSTOM_EMOJI.test(value) ||
    (value.length <= 16 && EMOJI_ONLY.test(value) && HAS_PICTURE.test(value)));

module.exports = { isValidReaction };
