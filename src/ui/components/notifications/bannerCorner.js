/** The top-centre banner stack's rule, pure: how many banners show whole. */

/**
 * How many banners, from the top, are shown whole in `room` pixels. If all fit, all show; else
 * the "+N more" row takes `moreRoom` of it. At least one shows, so a short screen is never left
 * with only the row.
 * @param {number[]} bottoms  each banner's bottom edge, measured from the first one's top
 */
export function wholeBannersFit(bottoms, room, moreRoom) {
    if (!bottoms.length || bottoms[bottoms.length - 1] <= room) return bottoms.length;
    let n = 0;
    while (n < bottoms.length && bottoms[n] <= room - moreRoom) n++;
    return Math.max(1, n);
}
