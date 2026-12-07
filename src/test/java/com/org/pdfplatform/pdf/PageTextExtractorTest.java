package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** V4.4.4.5 - the parallel page reader splits the book into ranges that cover every page exactly once, in order. */
class PageTextExtractorTest {

    @Test
    void smallPdfsAreReadOnOneThreadAsBefore() {
        assertEquals(1, PageTextExtractor.workers(5, 1000, 8));
        assertEquals(1, PageTextExtractor.workers(11, 1000, 8));
    }

    @Test
    void bigPdfsUseUpToFourWorkersAndAtMostTwoForHugeFiles() {
        assertEquals(4, PageTextExtractor.workers(104, 5_000_000, 8));
        assertEquals(2, PageTextExtractor.workers(104, 5_000_000, 2));
        assertEquals(2, PageTextExtractor.workers(104, 100L * 1024 * 1024, 8));
    }

    @Test
    void rangesCoverEveryPageOnceInOrder() {
        int[][] r = PageTextExtractor.ranges(104, 4);
        assertArrayEquals(new int[]{1, 26}, r[0]);
        assertArrayEquals(new int[]{79, 104}, r[3]);
        int[][] odd = PageTextExtractor.ranges(13, 3);
        assertArrayEquals(new int[]{1, 5}, odd[0]);
        assertArrayEquals(new int[]{6, 9}, odd[1]);
        assertArrayEquals(new int[]{10, 13}, odd[2]);
    }
}
