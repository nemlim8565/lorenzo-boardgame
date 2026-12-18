import React from 'react';

const TERM_REGEX =
  /(領地(?:高塔|卡)?|建築(?:高塔|卡)?|角色(?:高塔|卡)?|投資(?:高塔|卡)?|綠塔|藍塔|黃塔|紫塔)/g;

function getTermColorClass(term: string): string | null {
  if (term.startsWith('領地') || term === '綠塔') {
    return 'text-[#15803d] font-extrabold';
  }
  if (term.startsWith('角色') || term === '藍塔') {
    return 'text-[#1d4ed8] font-extrabold';
  }
  if (term.startsWith('建築') || term === '黃塔') {
    return 'text-[#b45309] font-extrabold';
  }
  if (term.startsWith('投資') || term === '紫塔') {
    return 'text-[#7e22ce] font-extrabold';
  }
  return null;
}

/**
 * 將規則／卡片／領袖／家族說明文字中的「領地（綠）、角色（藍）、建築（黃）、投資（紫）」字眼自動對應上色
 */
export const ColoredRuleText: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(TERM_REGEX);
  if (parts.length <= 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, idx) => {
        const cls = getTermColorClass(part);
        return cls ? (
          <span key={idx} className={cls}>
            {part}
          </span>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
};
