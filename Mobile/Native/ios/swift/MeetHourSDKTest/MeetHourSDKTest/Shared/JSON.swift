//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import Foundation

/// The SDK returns the API's JSON as `[String: Any]`. These helpers read it without crashing on a missing or
/// differently typed field (the API returns ids as numbers in some lists and as text in others).
typealias JSON = [String: Any]

/// A JSON object with a stable id, for SwiftUI lists.
struct Item: Identifiable {
    let id: String
    let json: JSON

    subscript(key: String) -> Any? { json[key] }
}

enum J {
    /// The value as text, or `fallback` when it's missing, null or empty.
    static func text(_ value: Any?, _ fallback: String = "—") -> String {
        guard let value, !(value is NSNull) else { return fallback }
        if let string = value as? String { return string.isEmpty ? fallback : string }
        if let number = value as? NSNumber {
            if CFGetTypeID(number) == CFBooleanGetTypeID() { return number.boolValue ? "Yes" : "No" }
            return number.stringValue
        }
        return "\(value)"
    }

    static func int(_ value: Any?) -> Int? {
        if let number = value as? NSNumber { return number.intValue }
        if let string = value as? String { return Int(string.trimmingCharacters(in: .whitespaces)) ?? Double(string).map { Int($0) } }
        return nil
    }

    static func double(_ value: Any?) -> Double? {
        if let number = value as? NSNumber { return number.doubleValue }
        if let string = value as? String { return Double(string) }
        return nil
    }

    /// 1, "1", true, "true" and "yes" are on.
    static func bool(_ value: Any?) -> Bool {
        if let number = value as? NSNumber { return number.boolValue }
        if let string = value as? String { return ["1", "true", "yes", "on"].contains(string.lowercased()) }
        return false
    }

    /// The first key that has a value.
    static func first(_ json: JSON, _ keys: [String]) -> Any? {
        for key in keys {
            if let value = json[key], !(value is NSNull) {
                if let string = value as? String, string.isEmpty { continue }
                return value
            }
        }
        return nil
    }

    static func object(_ value: Any?) -> JSON {
        if let dict = value as? JSON { return dict }
        // Some lists carry settings as a JSON string.
        if let string = value as? String, let data = string.data(using: .utf8),
           let dict = (try? JSONSerialization.jsonObject(with: data)) as? JSON {
            return dict
        }
        return [:]
    }

    /// The first list found under one of `keys`, at the top level or under `data`.
    static func list(_ json: JSON, _ keys: [String]) -> [JSON] {
        for key in keys {
            if let list = json[key] as? [Any] { return list.compactMap { $0 as? JSON } }
            if let data = json["data"] as? JSON, let list = data[key] as? [Any] { return list.compactMap { $0 as? JSON } }
        }
        if let list = json["data"] as? [Any] { return list.compactMap { $0 as? JSON } }
        return []
    }

    /// The first object found under one of `keys`, at the top level or under `data`, else `data`, else the body.
    static func objectFrom(_ json: JSON, _ keys: [String]) -> JSON {
        for key in keys {
            if let dict = json[key] as? JSON { return dict }
            if let data = json["data"] as? JSON, let dict = data[key] as? JSON { return dict }
        }
        return json["data"] as? JSON ?? json
    }

    /// Wraps objects as identifiable items, using the first id key that has a value.
    static func items(_ list: [JSON], idKeys: [String] = ["id"]) -> [Item] {
        list.enumerated().map { index, json in
            Item(id: first(json, idKeys).map { text($0) } ?? "row-\(index)", json: json)
        }
    }

    static func pretty(_ value: Any?) -> String {
        guard let value, !(value is NSNull) else { return "null" }
        if let string = value as? String { return string }
        guard JSONSerialization.isValidJSONObject(value),
              let data = try? JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys]) else {
            return "\(value)"
        }
        return String(data: data, encoding: .utf8) ?? "\(value)"
    }

    /// "Ada Lovelace" from first/last name fields, else the name, else the e-mail.
    static func personName(_ json: JSON) -> String {
        let firstName = text(first(json, ["first_name", "firstname"]), "")
        let lastName = text(first(json, ["last_name", "lastname"]), "")
        let full = "\(firstName) \(lastName)".trimmingCharacters(in: .whitespaces)
        if !full.isEmpty { return full }
        return text(first(json, ["name", "email"]), "Unnamed")
    }
}

/// Dates as the API writes them and as the app shows them.
enum Dates {
    private static let parsers: [DateFormatter] = ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd"].map {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = $0
        return formatter
    }

    static func parse(_ value: Any?) -> Date? {
        if let ms = J.int(value), ms > 100_000_000_000 { return Date(timeIntervalSince1970: Double(ms) / 1000) }
        guard let raw = value as? String, !raw.isEmpty else { return nil }
        let text = String(raw.prefix(19))
        for parser in parsers {
            if let date = parser.date(from: text) { return date }
        }
        return ISO8601DateFormatter().date(from: raw)
    }

    /// "Today", "Tomorrow", "Yesterday" or "Tue, 23 Dec" (with the year when it isn't this year).
    static func day(_ date: Date) -> String {
        let calendar = Calendar.current
        if calendar.isDateInToday(date) { return "Today" }
        if calendar.isDateInTomorrow(date) { return "Tomorrow" }
        if calendar.isDateInYesterday(date) { return "Yesterday" }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_GB")
        let sameYear = calendar.component(.year, from: date) == calendar.component(.year, from: Date())
        formatter.dateFormat = sameYear ? "EEE, d MMM" : "EEE, d MMM yyyy"
        return formatter.string(from: date)
    }

    /// "6:30 PM".
    static func time(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US")
        formatter.dateFormat = "h:mm a"
        return formatter.string(from: date)
    }

    /// "Tue, 23 Dec · 6:30 PM", or the value as it came.
    static func when(_ value: Any?) -> String {
        guard let date = parse(value) else { return J.text(value) }
        return "\(day(date)) · \(time(date))"
    }

    /// The API's duration "1:30" (hours:minutes) or minutes as "1 h 30 min".
    static func duration(_ value: Any?) -> String {
        var hours = 0, minutes = 0
        if let text = value as? String, text.contains(":") {
            let parts = text.split(separator: ":")
            hours = Int(parts[0]) ?? 0
            minutes = parts.count > 1 ? Int(parts[1]) ?? 0 : 0
        } else if let total = J.int(value) {
            hours = total / 60
            minutes = total % 60
        }
        if hours == 0 && minutes == 0 { return J.text(value) }
        return [hours > 0 ? "\(hours) h" : nil, minutes > 0 ? "\(minutes) min" : nil].compactMap { $0 }.joined(separator: " ")
    }

    static func format(_ date: Date, _ pattern: String) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = pattern
        return formatter.string(from: date)
    }
}

/// Amounts in minor units (cents) with their currency, e.g. 1999 "usd" → "USD 19.99".
func formatMinor(_ amount: Any?, currency: Any?) -> String {
    guard let minor = J.double(amount) else { return J.text(amount) }
    let code = J.text(currency, "usd").uppercased()
    return String(format: "%@ %.2f", code, minor / 100)
}
