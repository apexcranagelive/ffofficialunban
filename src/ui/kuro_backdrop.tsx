/**
 * #050507 ベースキャンバスおよび左上レッド・右下ブルーのシネマティック放射グロー背景。
 */
export function KuroBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 bg-[#050507]"
    >
      <div
        className="absolute -top-40 -left-40 w-[560px] h-[560px] md:w-[760px] md:h-[760px] rounded-full opacity-90"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 74, 74, 0.22) 0%, rgba(255, 51, 51, 0.08) 38%, rgba(5, 5, 7, 0) 70%)',
        }}
      />
      <div
        className="absolute -bottom-44 -right-40 w-[560px] h-[560px] md:w-[760px] md:h-[760px] rounded-full opacity-90"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 174, 255, 0.18) 0%, rgba(0, 174, 255, 0.06) 40%, rgba(5, 5, 7, 0) 72%)',
        }}
      />
    </div>
  );
}
