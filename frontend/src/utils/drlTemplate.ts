export interface DrlSubItem {
  code: string;
  label: string;
  note?: string;
  min: number;
  max: number;
  step?: number;
  isDeduction?: boolean;
  options?: { label: string; value: number }[];
}

export interface DrlCriterionTemplate {
  thu_tu: number;
  title: string;
  max: number;
  items: DrlSubItem[];
}

/**
 * Chuẩn hóa theo file Mẫu 01-PL2 - Phiếu đánh giá KQRL (Phieu_cham_diem.docx)
 * Học viện Công nghệ Bưu chính Viễn thông – Cơ sở tại TP. HCM
 */
export const DRL_TEMPLATE: DrlCriterionTemplate[] = [
  {
    thu_tu: 1,
    title: "Tiêu chí 1. Đánh giá về ý thức tham gia học tập",
    max: 20,
    items: [
      {
        code: "1.1",
        label: "Ý thức và thái độ trong học tập: Đi học đầy đủ, đúng giờ, nghiêm túc trong giờ học, giờ thực hành",
        min: 0,
        max: 3,
        step: 0.5,
      },
      {
        code: "1.2",
        label: "Kết quả học tập trong kỳ học",
        note: "Xuất sắc: 10đ | Giỏi: 8đ | Khá: 6đ | Trung bình: 4đ | Dưới TB: 0đ",
        min: 0,
        max: 10,
        options: [
          { label: "Dưới Trung bình (0 điểm)", value: 0 },
          { label: "Trung bình (4 điểm)", value: 4 },
          { label: "Khá (6 điểm)", value: 6 },
          { label: "Giỏi (8 điểm)", value: 8 },
          { label: "Xuất sắc (10 điểm)", value: 10 },
        ],
      },
      {
        code: "1.2b",
        label: "Trừ điểm học lại (phần lý thuyết / thực hành: -1 điểm/lần)",
        min: -10,
        max: 0,
        step: 1,
        isDeduction: true,
      },
      {
        code: "1.3",
        label: "Ý thức chấp hành tốt nội quy về các kỳ thi",
        note: "Tối đa 4đ. Trừ: Cấm thi (-2đ/môn), Khiển trách (-2đ), Cảnh cáo (-3đ), Đình chỉ (-4đ)",
        min: 0,
        max: 4,
        step: 1,
      },
      {
        code: "1.4",
        label: "Tham gia hoạt động ngoại khóa, sự kiện NCKH, học thuật, chuyên môn, CLB (0,5đ/sự kiện)",
        min: 0,
        max: 2,
        step: 0.5,
      },
      {
        code: "1.5",
        label: "Tinh thần vượt khó, phấn đấu vươn lên trong học tập (ĐTBCTL kỳ sau > kỳ trước; năm 1 HK1 không có điểm < 2,5)",
        min: 0,
        max: 1,
        step: 0.5,
      },
    ],
  },
  {
    thu_tu: 2,
    title: "Tiêu chí 2. Đánh giá về ý thức chấp hành nội quy, quy chế, quy định của Học viện",
    max: 25,
    items: [
      {
        code: "2.1",
        label: "Thực hiện nghiêm túc các nội quy, quy chế, quy định hiện hành trong Học viện",
        note: "Tối đa 15đ. Trừ: Không đóng học phí đúng quy định (-15đ), Vi phạm ngoại trú/nội trú (-5đ)",
        min: 0,
        max: 15,
        step: 1,
      },
      {
        code: "2.2",
        label: "Thực hiện nghiêm túc các buổi họp lớp / sinh hoạt đoàn thể do Học viện, Khoa, CVHT, Chi đoàn tổ chức",
        note: "Tối đa 5đ. Vắng 01 buổi không lý do: -1 điểm",
        min: 0,
        max: 5,
        step: 1,
      },
      {
        code: "2.3",
        label: "Tham gia các buổi hội thảo việc làm, định hướng nghề nghiệp do Học viện tổ chức (1đ/sự kiện, vắng -2đ)",
        min: 0,
        max: 5,
        step: 1,
      },
    ],
  },
  {
    thu_tu: 3,
    title: "Tiêu chí 3. Đánh giá về ý thức và kết quả tham gia hoạt động chính trị-xã hội, văn hóa, văn nghệ, thể thao, phòng chống tệ nạn xã hội",
    max: 20,
    items: [
      {
        code: "3.1",
        label: "Tham gia đầy đủ hoạt động chính trị, xã hội, văn hóa, văn nghệ, thể thao, tình nguyện, sinh hoạt chuyên đề (2đ/hoạt động)",
        min: 0,
        max: 10,
        step: 1,
      },
      {
        code: "3.2",
        label: "Tham gia công tác xã hội: hiến máu nhân đạo, ủng hộ người nghèo, thiên tai lũ lụt... (1đ/hoạt động)",
        min: 0,
        max: 4,
        step: 1,
      },
      {
        code: "3.3",
        label: "Tuyên truyền tích cực hình ảnh về Trường/Khoa trên các trang mạng xã hội (1đ/hoạt động)",
        min: 0,
        max: 3,
        step: 1,
      },
      {
        code: "3.4",
        label: "Tích cực tham gia phòng, chống tội phạm, các tệ nạn xã hội; phát hiện và báo cáo kịp thời",
        min: 0,
        max: 3,
        step: 1,
      },
      {
        code: "3.5",
        label: "Trừ điểm: Đưa thông tin sai lệch, chưa kiểm chứng, bình luận thiếu tích cực về Học viện/Khoa/ngành (-10 điểm)",
        min: -10,
        max: 0,
        step: 1,
        isDeduction: true,
      },
    ],
  },
  {
    thu_tu: 4,
    title: "Tiêu chí 4. Đánh giá ý thức công dân trong quan hệ cộng đồng",
    max: 25,
    items: [
      {
        code: "4.1",
        label: "Chấp hành nghiêm chỉnh chủ trương của Đảng, chính sách, pháp luật của Nhà nước, Học viện và địa phương nơi cư trú",
        min: 0,
        max: 8,
        step: 1,
      },
      {
        code: "4.2",
        label: "Tích cực tuyên truyền chủ trương, chính sách, pháp luật và giữ gìn vệ sinh chung",
        min: 0,
        max: 5,
        step: 1,
      },
      {
        code: "4.3",
        label: "Có mối quan hệ đúng mực với Thầy/Cô, cán bộ, nhân viên Học viện",
        min: 0,
        max: 5,
        step: 1,
      },
      {
        code: "4.4",
        label: "Có mối quan hệ tốt với bạn bè trong lớp và cộng đồng; tinh thần đoàn kết, sẻ chia, giúp đỡ nhau",
        min: 0,
        max: 5,
        step: 1,
      },
      {
        code: "4.5",
        label: "Được biểu dương khen thưởng trong các hoạt động liên quan đến ý thức công dân trong quan hệ cộng đồng",
        min: 0,
        max: 2,
        step: 1,
      },
      {
        code: "4.6",
        label: "Trừ điểm: Vi phạm an ninh, trật tự xã hội; an toàn giao thông có giấy báo của cơ quan hữu quan (-5 điểm)",
        min: -5,
        max: 0,
        step: 1,
        isDeduction: true,
      },
    ],
  },
  {
    thu_tu: 5,
    title: "Tiêu chí 5. Đánh giá về ý thức và kết quả tham gia phụ trách lớp, các đoàn thể, thành tích đặc biệt",
    max: 10,
    items: [
      {
        code: "5.1",
        label: "Ban cán sự lớp, BCH Chi đoàn/Đoàn/Hội, Chủ nhiệm/Phó chủ nhiệm CLB trực thuộc Học viện/Khoa hoàn thành nhiệm vụ",
        min: 0,
        max: 4,
        step: 1,
      },
      {
        code: "5.2",
        label: "Thành viên CLB/đội nhóm hoàn thành tốt nhiệm vụ; CTV tham gia tích cực vào hoạt động chung cấp Học viện/Khoa",
        min: 0,
        max: 3,
        step: 1,
      },
      {
        code: "5.3",
        label: "Thành tích đặc biệt: Đạt giải thưởng NCKH, Olympic các cấp; huy chương/giấy khen văn hóa, văn nghệ, thể thao, cộng đồng",
        min: 0,
        max: 3,
        step: 1,
      },
    ],
  },
];

export function computeRankLabel(total: number): string {
  if (total >= 90) return "Xuất sắc";
  if (total >= 80) return "Tốt";
  if (total >= 65) return "Khá";
  if (total >= 50) return "Trung bình";
  return "Yếu";
}
