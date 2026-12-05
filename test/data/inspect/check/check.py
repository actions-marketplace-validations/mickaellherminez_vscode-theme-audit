# Counts the words of text files
import re
import sys
from collections import Counter
from dataclasses import dataclass

STOP_WORDS = {'the', "a", 'of'}
MIN_LENGTH = 3
pattern = re.compile(r'\w+')


@dataclass
class Report:
    """The words of a file."""
    path: str
    total: int = 0

    def show(self, rows, limit=10, *, reverse=False):
        rows = sorted(rows, key=lambda row: row[1], reverse=reverse)
        for word, count in rows[:limit]:
            print(f'{word} has {count}')


class EmptyFile(ValueError):
    """Raised for a file without text."""


def read(path: str) -> list[str]:
    with open(path, encoding='utf-8') as source:
        text = source.read()
    if not text:
        raise EmptyFile(path)
    return text.split('\n')


def words(lines, minimum=MIN_LENGTH):
    for line in lines:
        for match in pattern.finditer(line):
            word = match.group().lower()
            if len(word) < minimum or word in STOP_WORDS:
                continue
            elif word == 'end':
                break
            yield word


async def fetch(session, url):
    return await session.get(url)


def main(paths):
    totals = Counter()
    index = 0
    while index < len(paths):
        try:
            found = list(words(read(paths[index])))
        except (OSError, EmptyFile) as error:
            print('skipped', error)  # the next file may work
        else:
            totals.update(found)
        finally:
            index += 1
    share = 100 * 0.5
    return totals, share


if __name__ == '__main__':
    main(sys.argv[1:])
