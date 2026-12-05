type DiscoverableCircle = {
  name: string;
  description: string | null;
  member_count: number;
  max_members: number;
};

const normalise = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function findCircles<T extends DiscoverableCircle>(circles: T[], query: string): T[] {
  const words = normalise(query.trim()).split(/\s+/).filter(Boolean);
  return circles.filter((circle) => {
    const text = normalise(`${circle.name} ${circle.description ?? ''}`);
    return words.every((word) => text.includes(word));
  }).sort((a, b) => Number(a.member_count >= a.max_members) - Number(b.member_count >= b.max_members));
}
