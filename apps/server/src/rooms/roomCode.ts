/** No I or O: they are easy to misread as 1 and 0. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function newRoomCode(taken: (code: string) => boolean, random: () => number = Math.random): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join("");
    if (!taken(code)) return code;
  }
  throw new Error("No free room code");
}
