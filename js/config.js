export const CONFIG = {
  /**
   * Mật mã mở khóa.
   * Lưu ý: đây là web static => không thể bảo mật tuyệt đối.
   * Nếu cần “xịn” hơn: dùng Netlify Functions để validate.
   */
  PASSWORD: 'tet2026',

  /** Số coin cần để "đầy" heo (sau khi đã có 40 coin sẵn) */
  TARGET_COINS: 20,

  /** Giới hạn tối đa coin để tránh lag */
  MAX_COINS: 60, // 40 sẵn + 20 drop

  /** Số coin sẵn bên trong heo */
  TOTAL_INSIDE: 40,

  /** Giới hạn số coin được drop */
  DROP_LIMIT: 20,

  /** Bật SFX tiếng "ting" khi coin chạm (WebAudio synth, không cần file) */
  COIN_SFX: true,

  /** Bật rung khi chạm (mobile) */
  HAPTIC_MS: 15,

  /** Đường dẫn model */
  ASSETS: {
    PIG_GLB: './assets/piggy_bank_glass.glb',
    COIN_GLB: './assets/gold_coins_material.glb'
  },

  /** Ảnh trong Lì xì #1 */
  PHOTOS: ['./photos/p1.svg', './photos/p2.svg', './photos/p3.svg', './photos/p4.svg', './photos/p5.svg'],

  /** Nội dung thư trong Lì xì #3 */
  LETTER: `Em yêu,

Vậy là một năm nữa lại khép lại, anh ngồi viết cho em những dòng này khi lòng bình yên lạ. Năm cũ có thể đã mang đến cho em nhiều niềm vui, cũng có thể còn đâu đó những mệt mỏi chưa kịp gọi tên. Nhưng anh mong em biết rằng: dù năm ấy có thế nào, em vẫn đã rất cố gắng rồi.

Bước sang năm mới, anh không mong điều gì quá lớn lao. Anh chỉ mong em khỏe mạnh hơn một chút, cười nhiều hơn một chút, và học cách dịu dàng với chính mình. Nếu có ngày nào đó em thấy chông chênh, hãy nhớ rằng luôn có anh ở đây – không ồn ào, không hứa hẹn xa xôi, chỉ là ở bên.

Anh hy vọng năm mới sẽ đối xử với em nhẹ nhàng hơn năm cũ. Hy vọng những ước mơ em ấp ủ sẽ dần có hình hài, những nỗi buồn rồi cũng tìm được nơi để đặt xuống. Và nếu con đường phía trước có dài, anh mong mình vẫn nắm tay nhau, chậm rãi mà đi.

Chúc em một năm mới an yên.
Anh thương em, không vì năm mới – mà vì mỗi ngày.`,

  /** Text “bí mật lớn” */
  LUCKY_LINE: 'Em là người may mắn nhất năm 2026.'
};
