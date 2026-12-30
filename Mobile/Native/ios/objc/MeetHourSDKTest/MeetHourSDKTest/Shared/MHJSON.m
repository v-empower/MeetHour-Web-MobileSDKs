//
//  MHJSON.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHJSON.h"

NSString *MHText(id value, NSString *fallback) {
    if (!value || value == NSNull.null) return fallback;
    if ([value isKindOfClass:NSString.class]) return [value length] ? value : fallback;
    if ([value isKindOfClass:NSNumber.class]) return [value stringValue];
    return [value description];
}

NSInteger MHInt(id value, NSInteger fallback) {
    if ([value isKindOfClass:NSNumber.class]) return [value integerValue];
    if ([value isKindOfClass:NSString.class]) {
        NSScanner *scanner = [NSScanner scannerWithString:value];
        NSInteger result;
        if ([scanner scanInteger:&result]) return result;
    }
    return fallback;
}

BOOL MHBool(id value) {
    if ([value isKindOfClass:NSNumber.class]) return [value boolValue];
    if ([value isKindOfClass:NSString.class]) {
        NSString *lower = [value lowercaseString];
        return [lower isEqualToString:@"1"] || [lower isEqualToString:@"true"] || [lower isEqualToString:@"yes"];
    }
    return NO;
}

id MHFirst(NSDictionary *dict, NSArray<NSString *> *keys) {
    if (![dict isKindOfClass:NSDictionary.class]) return nil;
    for (NSString *key in keys) {
        id value = dict[key];
        if (value && value != NSNull.null && !([value isKindOfClass:NSString.class] && [value length] == 0)) return value;
    }
    return nil;
}

static NSArray<NSDictionary *> *MHDictionaries(NSArray *list) {
    NSMutableArray *out = [NSMutableArray array];
    for (id item in list) {
        if ([item isKindOfClass:NSDictionary.class]) [out addObject:item];
    }
    return out;
}

NSArray<NSDictionary *> *MHList(id json, NSArray<NSString *> *keys) {
    if (![json isKindOfClass:NSDictionary.class]) return [json isKindOfClass:NSArray.class] ? MHDictionaries(json) : @[];
    NSDictionary *data = [json[@"data"] isKindOfClass:NSDictionary.class] ? json[@"data"] : nil;
    for (NSString *key in keys) {
        if ([json[key] isKindOfClass:NSArray.class]) return MHDictionaries(json[key]);
        if ([data[key] isKindOfClass:NSArray.class]) return MHDictionaries(data[key]);
    }
    if ([json[@"data"] isKindOfClass:NSArray.class]) return MHDictionaries(json[@"data"]);
    return @[];
}

NSDictionary *MHObject(id json, NSArray<NSString *> *keys) {
    if (![json isKindOfClass:NSDictionary.class]) return @{};
    NSDictionary *data = [json[@"data"] isKindOfClass:NSDictionary.class] ? json[@"data"] : nil;
    for (NSString *key in keys) {
        if ([json[key] isKindOfClass:NSDictionary.class]) return json[key];
        if ([data[key] isKindOfClass:NSDictionary.class]) return data[key];
    }
    return data ?: json;
}

NSDictionary *MHDictionary(id value) {
    if ([value isKindOfClass:NSDictionary.class]) return value;
    if ([value isKindOfClass:NSString.class]) {
        id parsed = [NSJSONSerialization JSONObjectWithData:[value dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
        if ([parsed isKindOfClass:NSDictionary.class]) return parsed;
    }
    return @{};
}

NSString *MHPrettyJSON(id object) {
    if (!object) return @"{}";
    if ([object isKindOfClass:NSString.class]) return object;
    if (![NSJSONSerialization isValidJSONObject:object]) return [object description];
    NSData *data = [NSJSONSerialization dataWithJSONObject:object
                                                   options:NSJSONWritingPrettyPrinted | NSJSONWritingSortedKeys | NSJSONWritingWithoutEscapingSlashes
                                                     error:nil];
    return data ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : [object description];
}

static NSDateFormatter *MHFormatter(NSString *pattern) {
    NSDateFormatter *formatter = [[NSDateFormatter alloc] init];
    formatter.locale = [NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
    formatter.dateFormat = pattern;
    return formatter;
}

NSDate *MHParseDate(id value) {
    if ([value isKindOfClass:NSNumber.class] || ([value isKindOfClass:NSString.class] && [value rangeOfString:@"^\\d{12,}$" options:NSRegularExpressionSearch].location != NSNotFound)) {
        double ms = [value doubleValue];
        return ms > 100000000000 ? [NSDate dateWithTimeIntervalSince1970:ms / 1000] : nil;
    }
    if (![value isKindOfClass:NSString.class] || [value length] < 10) return nil;
    for (NSString *pattern in @[@"yyyy-MM-dd HH:mm:ss", @"yyyy-MM-dd'T'HH:mm:ssZZZZZ", @"yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ", @"yyyy-MM-dd HH:mm", @"yyyy-MM-dd"]) {
        NSDate *date = [MHFormatter(pattern) dateFromString:value];
        if (date) return date;
    }
    return nil;
}

NSString *MHFormatDay(NSDate *date) {
    NSCalendar *calendar = NSCalendar.currentCalendar;
    if ([calendar isDateInToday:date]) return @"Today";
    if ([calendar isDateInTomorrow:date]) return @"Tomorrow";
    if ([calendar isDateInYesterday:date]) return @"Yesterday";
    BOOL thisYear = [calendar component:NSCalendarUnitYear fromDate:date] == [calendar component:NSCalendarUnitYear fromDate:NSDate.date];
    return MHFormatDate(date, thisYear ? @"EEE, d MMM" : @"EEE, d MMM yyyy");
}

NSString *MHFormatTime(NSDate *date) {
    return MHFormatDate(date, @"h:mm a");
}

NSString *MHFormatWhen(id value) {
    NSDate *date = MHParseDate(value);
    return date ? [NSString stringWithFormat:@"%@ · %@", MHFormatDay(date), MHFormatTime(date)] : MHText(value, @"—");
}

NSString *MHFormatDuration(id value) {
    NSArray *parts = [MHText(value, @"") componentsSeparatedByString:@":"];
    NSInteger hours = MHInt(parts.firstObject, 0), minutes = parts.count > 1 ? MHInt(parts[1], 0) : 0;
    if (hours == 0 && minutes == 0) return MHText(value, @"—");
    NSMutableArray *out = [NSMutableArray array];
    if (hours) [out addObject:[NSString stringWithFormat:@"%ld h", (long)hours]];
    if (minutes) [out addObject:[NSString stringWithFormat:@"%ld min", (long)minutes]];
    return [out componentsJoinedByString:@" "];
}

NSString *MHFormatMinor(id amount, id currency) {
    double value = [MHText(amount, @"0") doubleValue] / 100.0;
    return [NSString stringWithFormat:@"%.2f %@", value, MHText(currency, @"usd").uppercaseString];
}

NSString *MHFormatDate(NSDate *date, NSString *pattern) {
    NSDateFormatter *formatter = MHFormatter(pattern);
    formatter.locale = [pattern containsString:@"EEE"] || [pattern containsString:@"MMM"] ? NSLocale.currentLocale : formatter.locale;
    return [formatter stringFromDate:date];
}

NSString *MHPersonName(NSDictionary *person) {
    NSString *first = MHText(MHFirst(person, @[@"first_name", @"firstname"]), @"");
    NSString *last = MHText(MHFirst(person, @[@"last_name", @"lastname"]), @"");
    NSString *full = [[NSString stringWithFormat:@"%@ %@", first, last] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
    if (full.length) return full;
    return MHText(MHFirst(person, @[@"name", @"email"]), @"—");
}
