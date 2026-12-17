"""Rule engine (forward chaining) for AlergiCek. Reads the same Cypher files as Neo4j."""
from .knowledge import KnowledgeBase, load
from .engine import RULES, RuleEngine

__all__ = ["KnowledgeBase", "load", "RuleEngine", "RULES"]
