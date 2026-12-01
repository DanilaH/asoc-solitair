package com.danilah.asocsolitair;

final class BridgeNumbers {
    private BridgeNumbers() {}
    static long counter(Object value) {
        if (!(value instanceof Number)) return -1;
        double number = ((Number) value).doubleValue();
        if (!Double.isFinite(number) || number < 0 || number > 9007199254740991L || number != Math.rint(number)) return -1;
        return ((Number) value).longValue();
    }
}
