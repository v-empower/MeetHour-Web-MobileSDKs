//
//  MHJSON.h
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Small readers for the API's JSON, which varies a little between endpoints (numbers as strings, lists under the
//  top level or under `data`).

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// The value as text: strings as they are, numbers formatted, nil/NSNull as the fallback.
NSString *MHText(id _Nullable value, NSString *fallback);
/// The value as an integer, or the fallback.
NSInteger MHInt(id _Nullable value, NSInteger fallback);
/// The value as a boolean: 1, "1", true, "true", "yes".
BOOL MHBool(id _Nullable value);
/// The first key of the dictionary that has a value.
id _Nullable MHFirst(NSDictionary *_Nullable dict, NSArray<NSString *> *keys);
/// The first list of dictionaries under one of the keys, at the top level or under `data`.
NSArray<NSDictionary *> *MHList(id _Nullable json, NSArray<NSString *> *keys);
/// The first dictionary under one of the keys, at the top level or under `data`; else the object itself.
NSDictionary *MHObject(id _Nullable json, NSArray<NSString *> *keys);
/// A dictionary, or a JSON string holding one (meeting settings are a string in the lists).
NSDictionary *MHDictionary(id _Nullable value);
/// Pretty-printed JSON.
NSString *MHPrettyJSON(id _Nullable object);
/// Parses "yyyy-MM-dd HH:mm:ss" (or ISO 8601, or epoch milliseconds).
NSDate *_Nullable MHParseDate(id _Nullable value);
/// "Today", "Tomorrow", "Yesterday" or "Tue, 23 Dec" (with the year when it isn't this year).
NSString *MHFormatDay(NSDate *date);
/// "6:30 PM".
NSString *MHFormatTime(NSDate *date);
/// "Tue, 23 Dec · 6:30 PM", or the raw text when it isn't a date.
NSString *MHFormatWhen(id _Nullable value);
/// The API's duration "1:30" as "1 h 30 min".
NSString *MHFormatDuration(id _Nullable value);
/// Minor units (cents) with the currency, e.g. "19.99 USD".
NSString *MHFormatMinor(id _Nullable amount, id _Nullable currency);
/// A date formatted with the pattern in the POSIX locale.
NSString *MHFormatDate(NSDate *date, NSString *pattern);
/// "First Last", else the name, else the e-mail.
NSString *MHPersonName(NSDictionary *person);

NS_ASSUME_NONNULL_END
