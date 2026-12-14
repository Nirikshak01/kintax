package openui

// StatementKind classifies statements per language.md section 2.1.
type StatementKind int

const (
	StmtValue StatementKind = iota
	StmtState
	StmtQuery
	StmtMutation
)

// Statement represents a top-level `name = expr` binding.
type Statement struct {
	Name       string
	Kind       StatementKind
	Expr       Expr
	Raw        string
	Incomplete bool
}

// Expr is a parsed OpenUI Lang expression node.
type Expr interface {
	isExpr()
}

// LiteralKind distinguishes primitive literal types.
type LiteralKind int

const (
	LitString LiteralKind = iota
	LitNumber
	LitBool
	LitNull
)

// LiteralExpr represents a string, number, boolean, or null literal.
type LiteralExpr struct {
	Kind LiteralKind
	Str  string
	Num  float64
	Bool bool
}

func (*LiteralExpr) isExpr() {}

// RefExpr represents a bare identifier or $state variable reference.
type RefExpr struct {
	Name    string
	IsState bool
}

func (*RefExpr) isExpr() {}

// ArrayExpr represents `[elem1, elem2, ...]`.
type ArrayExpr struct {
	Elements []Expr
}

func (*ArrayExpr) isExpr() {}

// ObjectEntry is one key-value pair in an ObjectExpr.
type ObjectEntry struct {
	Key   string
	Value Expr
}

// ObjectExpr represents `{ key: val, ... }`.
type ObjectExpr struct {
	Entries []ObjectEntry
}

func (*ObjectExpr) isExpr() {}

// CallExpr represents `Component(...)` or `@Func(...)`.
type CallExpr struct {
	Name     string
	IsFunc   bool
	Args     []Expr
}

func (*CallExpr) isExpr() {}

// MemberExpr represents `target.field`.
type MemberExpr struct {
	Target Expr
	Field  string
}

func (*MemberExpr) isExpr() {}

// IndexExpr represents `target[index]`.
type IndexExpr struct {
	Target Expr
	Index  Expr
}

func (*IndexExpr) isExpr() {}

// UnaryExpr represents `!expr` or `-expr`.
type UnaryExpr struct {
	Op      string
	Operand Expr
}

func (*UnaryExpr) isExpr() {}

// BinaryExpr represents `left op right`.
type BinaryExpr struct {
	Op    string
	Left  Expr
	Right Expr
}

func (*BinaryExpr) isExpr() {}

// TernaryExpr represents `cond ? thenExpr : elseExpr`.
type TernaryExpr struct {
	Cond Expr
	Then Expr
	Else Expr
}

func (*TernaryExpr) isExpr() {}

// AssignExpr represents `$name = expr` inside an expression (binding assignment).
type AssignExpr struct {
	Name  string
	Value Expr
}

func (*AssignExpr) isExpr() {}
