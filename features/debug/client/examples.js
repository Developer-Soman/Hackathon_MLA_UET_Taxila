export const LANGUAGE_OPTIONS = [
  { id: 'auto', label: 'Auto-Detect', staticNote: 'Detects language from code' },
  { id: 'javascript', label: 'JavaScript', staticNote: 'Full AST static checks' },
  { id: 'nodejs', label: 'Node.js', staticNote: 'Full AST static checks' },
  { id: 'java', label: 'Java', staticNote: 'AI review (no local Java AST)' },
  { id: 'cpp', label: 'C++', staticNote: 'AI review (no local C++ AST)' },
  { id: 'python', label: 'Python', staticNote: 'AI review (no local Python AST)' },
  { id: 'typescript', label: 'TypeScript', staticNote: 'AI review (no local TS AST)' },
];

export function detectLanguageClient(code) {
  const src = String(code || '');
  if (!src.trim()) return 'javascript';
  if (/#include\s*<|std::\w+|cout\s*<<|cin\s*>>|nullptr\b/.test(src)) return 'cpp';
  if (/\bpublic\s+class\b|\bSystem\.out\.print|\bpublic\s+static\s+void\s+main\b|\bArrayList\s*</.test(src)) return 'java';
  if (/^\s*def\s+\w+\s*\(.*\)\s*:|^\s*elif\s+|^\s*except\b.*:/m.test(src)) return 'python';
  if (/:\s*(string|number|boolean|Record<|Array<)\b|\binterface\s+\w+\s*\{/.test(src)) return 'typescript';
  if (/\brequire\s*\(|process\.env\b|module\.exports\b/.test(src)) return 'nodejs';
  return 'javascript';
}

export const DEMO_EXAMPLES = [
  {
    id: 'java-library',
    label: 'Demo 1: Java (Library)',
    language: 'java',
    errorText: 'NullPointerException when checking out an empty title or missing book',
    context: 'Student library loan manager with book lookup, validation, and exception handling.',
    code: `import java.util.ArrayList;
import java.util.List;

public class LibraryManager {
    static class Book {
        String title;
        boolean available = true;
        Book(String title) { this.title = title; }
    }

    private final List<Book> catalog = new ArrayList<>();

    public void addBook(String title) {
        if (title == null || title.trim().isEmpty()) {
            throw new IllegalArgumentException("Book title cannot be empty.");
        }
        catalog.add(new Book(title.trim()));
    }

    public boolean borrowBook(String query) {
        try {
            for (Book book : catalog) {
                if (book.title == query && book.available) {
                    book.available = false;
                    return true;
                }
            }
        } catch (Exception e) {
            // Silently ignored
        }
        return false;
    }

    public static void main(String[] args) {
        LibraryManager lib = new LibraryManager();
        lib.addBook("Clean Code");
        System.out.println("Borrowed: " + lib.borrowBook(new String("Clean Code")));
    }
}`,
  },
  {
    id: 'js-expenses',
    label: 'Demo 2: JavaScript (Expenses)',
    language: 'javascript',
    errorText: 'Returns wrong total when discount coupon is applied and fails on invalid JSON',
    context: 'Expense tracker helper calculating category totals from serialized receipts.',
    code: `function summarizeExpenses(rawPayload, discountCode, taxRate) {
  var total = 0;
  var unusedAuditFlag = true;
  var items = JSON.parse(rawPayload);

  if (!Array.isArray(items)) {
    throw new Error("Expected an array of expenses.");
  }

  for (var i = 0; i < items.length; i++) {
    if (items[i].amount > 0) {
      if (items[i].approved == true) {
        total += items[i].amount;
      }
    }
  }

  if (discountCode == "TEAM10") {
    total = total - 10;
  }

  return (total * (1 + taxRate)).toFixed(2);
}`,
  },
  {
    id: 'cpp-gradebook',
    label: 'Demo 3: C++ (Gradebook)',
    language: 'cpp',
    errorText: 'Average score drops decimal precision and crashes when student list is empty',
    context: 'Undergraduate gradebook calculating class average and highest score.',
    code: `#include <iostream>
#include <vector>
#include <string>

struct Student {
    std::string name;
    int score;
};

double calculateAverage(const std::vector<Student>& students) {
    int total = 0;
    for (size_t i = 0; i < students.size(); ++i) {
        if (students[i].score < 0 || students[i].score > 100) {
            std::cerr << "Invalid score for " << students[i].name << "\\n";
            continue;
        }
        total += students[i].score;
    }
    return total / students.size();
}

int main() {
    std::vector<Student> roster = {{"Amina", 85}, {"Bilal", 92}};
    std::cout << "Class average: " << calculateAverage(roster) << "\\n";
    return 0;
}`,
  },
  {
    id: 'python-inventory',
    label: 'Demo 4: Python (Inventory)',
    language: 'python',
    errorText: 'Previous order items leak into the next order and zero quantity raises ZeroDivisionError',
    context: 'Small shop order processor validating stock and computing unit price.',
    code: `def add_order_item(name, qty, price, order_items=[]):
    if qty <= 0 or price < 0:
        raise ValueError("Quantity must be positive and price non-negative.")
    order_items.append({"name": name, "qty": qty, "price": price})
    return order_items

def average_unit_price(order_items):
    total_cost = 0
    total_qty = 0
    try:
        for item in order_items:
            total_cost += item["qty"] * item["price"]
            total_qty += item["qty"]
        return total_cost / total_qty
    except Exception:
        return 0`,
  },
];
