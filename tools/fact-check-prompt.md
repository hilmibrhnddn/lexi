# Checking facts against their textbook section

Lexi's facts are written in plain language from one section of an open textbook and checked against that section's text. Lexi is a vocabulary app for adult English learners. `python -I tools/fact_check_packet.py <subject>` (or `--part N/M` for one part of the subject) writes a packet to `.cache/check/`: each unchecked fact, followed by the text of the section it cites. Facts that share a section show the text once. A checker who did not write the facts reads the packet.

## For each fact

1. **Compare every factual claim with the section text.** Read the title, hook, what, points, example, "Did you know?" and both trivia questions and their answers. List:
   - any claim the text does not support;
   - any wrong number, name or date;
   - any sentence copied word for word (or nearly) from the section.
2. **A clearly hypothetical everyday example is fine** (a made-up shopper, a made-up town) as long as it illustrates what the section says and is not presented as a real event.
3. **"Did you know?"** is a claim like any other: flag it when the section does not support it.
4. **Plain English for an adult English learner.** Flag long or tangled sentences, idioms and slang a learner would stumble on, and technical terms used without a short explanation in the fact itself.
5. **Both trivia questions.** Each must be answerable from the fact page itself (not from outside knowledge or from the section only), and must have exactly one right option: the marked answer is right, and no other option is also right or arguably right.

## Answer

For each fact id, answer `OK`, or a numbered list of problems. For each problem say which field it is in, the rule above, what is wrong and, where you can, a suggested fix. For example:

```
psychology-motivation-needs
1. points[2] (rule 1): says "five levels"; the section lists a pyramid of five needs but the text only names four. Name the fifth or say "several levels".
2. questions[1] (rule 5): options 0 and 2 are both correct.
psychology-sleep-cycles
OK
```

The writer fixes the flagged facts, a checker re-checks only those, and the loop repeats until none fail. Only then is `"checked"` set to `true` and `npm run facts` run.
