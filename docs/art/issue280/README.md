# Launcher 0.22.23 / Code103

Selected B+ centered cover. Original 512×512 PNG is also the exact pre-API26 square launcher at `native/android/app/src/main/res/drawable-nodpi/asoc_icon_square.png`.

- Original opaque PNG SHA256: `4e869c342672e86ae91c76c24c9acf07381fbfb90adb82ce6785db88e78d84d6`.
- Original source SVG (embedded card artwork from the game's own content), `launcher-0.22.23.svg`: SHA256 `0f5f39f7584d77b9f8d40f0fb26a0d2204f3d99074a50f7e57635e26489a078f`.
- Transparent adaptive foreground 432×432, SHA256 `d0cd50155c4791f9770fd632e538a0620198b6ecc9ff3dfec99b6c8fa2f3e132`: same foreground objects, uniform translation and scale. Observed alpha bounds [125,89,302,339], maximum radius 129.634 of 132 pixels (66dp safe circle in a 108dp layer).
- Opaque adaptive background 432×432 SHA256 `a57b691a9075641c4513e36fa5fb4f01e8a57f49235acad79b3878f88e3c8438`. Full bleed. Round pre-API26 composited 512×512 alpha-corner image SHA256 `14ed06ee5670d7c64df22f1cd6bc604cca08ccd3f05585d5ba8f22a167d4f665`.
- Both adaptive launcher masks use the same layers, splash uses the transparent foreground over the matching solid green, notification small icon is unchanged. The approved market icon is the complete square, not the padded adaptive layer.

Source/preview geometry is not a device acceptance result. Device evidence is recorded separately by the candidate CI.
