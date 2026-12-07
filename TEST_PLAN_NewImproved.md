# NewImproved - what to test

1. **Light and no zombies**: run `Application_run_with_RabbitMQ.bat` or `Run_All.bat`; Task Manager shows fewer, memory-capped `java.exe`; after Stop none of this folder remains. With a 100+ page Kannada PDF the buttons answer at once and the voice starts within seconds.
2. **Text only**: upload the English 10th book and the Nursery Rhymes sample - no watermark pieces, boxes, symbols or dotted lines are spoken. On a scanned page press "Read by picture (OCR)"; the answer of `/api/v1/lang/ocr` now has `textInPicture` (false for a photo-only page).
3. **Right strip**: with the nature background on, the far-right strip behind the School tab shows the background.
4. Speed per language: note seconds from Analyze to the first spoken line for Kannada, Tamil, Telugu, Malayalam, Hindi, Marathi, Urdu, Spanish, French.

## Text in pictures (added)
1. Choose a PNG/JPG of a coloured nursery-rhyme page -> Analyze -> the page shows as a picture page -> "Read by picture (OCR)": the lines of the rhyme appear in order (response field `view` shows which view won; `original` = plain).
2. Same with a clean black-on-white page: `boosted=false`, no extra delay.
3. Kannada / Tamil rhyme picture: needs that language's Tesseract data (the PC check installs it) - report any language where the text is still poor.
