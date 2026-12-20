export function BrandMark() {
  // 保持图案按 16 格的两倍居中，页头缩放时只改变四周的留白。
  return (
    <img
      src={`${import.meta.env.BASE_URL}favicon.svg`}
      alt=""
      draggable="false"
      width="34"
      height="34"
      class="block flex-shrink-0 rounded-[25%] bg-ink object-none shadow-[0_5px_12px_-5px_rgba(36,27,34,0.45)] max-[720px]:size-[30px]"
    />
  )
}
