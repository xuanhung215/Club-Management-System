export default function PlaceholderPage({ title, note }: { title: string; note?: string }) {
  return (
    <div className="bg-white rounded-xl border shadow-sm p-8">
      <h1 className="text-2xl font-bold text-ptit-blueDark">{title}</h1>
      <p className="text-gray-500 mt-2">{note || "Tính năng này sẽ được triển khai ở các ngày tiếp theo (theo kế hoạch Tuần 1)."}</p>
    </div>
  );
}
