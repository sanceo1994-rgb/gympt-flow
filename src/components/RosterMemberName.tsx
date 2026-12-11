export function RosterMemberName({ name, profileName }: { name: string; profileName?: string | null }) {
  return (
    <>
      {name}
      {profileName && (
        <span className="ml-1 text-[10px] font-medium text-gray-500" title="회원 설정 이름">
          ({profileName})
        </span>
      )}
    </>
  );
}
