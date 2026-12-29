# Request: write a held-out test set (English school notices)
You are an independent author. You are not part of the development of this app and you must not guess how it is built. The app takes the ORIGINAL and the REVISED version of a school notice as plain text. A parent picks a grade and a class, and the app lists the changed sentences that concern that child first. Your set is used once for scoring, after development is finished.

## What to write
- Exactly 7 pairs. Natural American elementary school English, 5 to 10 sentences each, like a real newsletter or email to families. No real school or person names. Topics for this batch: {TOPICS}. One topic per pair.
- Vary how the audience is written, across the batch: "Grade 2", "2nd grade", "second graders", "Grades 3-4", "Grades 2 and 5", "K-5", "all grades", "all students", "Grade 5 Class 2", "Room 1" as a class label, "Mrs. L.'s class" at most once, a heading such as "Grade 6 Information" followed by sentences that do not repeat the grade, and sentences with no audience at all (these concern everyone).
- Each pair has 1 to 4 changes. Mix date, time, place, audience, item and wording changes. Across the batch include: changes with a condition ("if it rains", "unless", "weather permitting"), one sentence that covers two grades with different details, a sentence split in two or two merged into one, an added sentence, a removed sentence, a notice that is entirely for one grade (stated in the first line), and exactly 1 pair with wording-only edits.
- Also include sentences where a grade is mentioned but is not the audience (for example a place or another event). Use "a.m." / "p.m." and titles such as "Ms." naturally.
- Grades 1 to 6, classes 1 to 2.

## Output: one JSON object and nothing else
{"pairs":[{"id":"{PREFIX}01","original":["..."],"revised":["..."],"original_headings":[0],"revised_headings":[0],"changes":[{"original_idx":[1],"revised_idx":[1],"audience":{"grades":[3,4],"classes":"all"},"kind":"date|time|place|audience|item|wording|added|removed|split|merge","note":"short"}]}]}
- original and revised are arrays; every element is exactly one sentence or one heading line. original_headings / revised_headings list the 0-based indexes of heading lines (empty array if none).
- changes: one entry per changed sentence, complete: every sentence that differs between the two arrays must be covered by a change, and unchanged sentences must not be listed. original_idx/revised_idx are 0-based index arrays; [] for an added or removed side.
- audience: only the grades and classes whose situation is affected by that change. No audience in the text means grades [1,2,3,4,5,6]. K-5 means [1,2,3,4,5]. classes is "all", [1] or [2]. For a named teacher's class with no grade stated, use all grades.
