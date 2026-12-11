export default function PlaceholderPage({ title, note }: { title: string; note?: string }) {
  return (
    <div className="bg-ptit-pink/40 border-2 border-ptit-salmon rounded-2xl p-8">
      <h1 className="text-2xl font-extrabold text-ptit-red uppercase">{title}</h1>
      <p className="text-gray-700 mt-2 text-sm">
        {note || "Tính năng này sẽ được triển khai ở các ngày tiếp theo (theo kế hoạch Tuần 1)."}
      </p>
    </div>
  );
}
